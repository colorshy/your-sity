import { Storage } from "node-appwrite";
import { requireResident } from "@/lib/auth";
import { appwriteConfig } from "@/lib/appwrite/config";
import { apiClient } from "@/lib/appwrite/server";
import { membershipId } from "@/lib/appwrite/service";
import {
  attachmentExtensionByMime,
  draftLifetimeMs,
  isAttachmentMime,
  maxAttachmentsPerMessage,
  messageBucket,
  sanitizeFileName,
  uploadChunkBytes,
  validAttachmentPart,
  validateAttachment,
} from "@/lib/appwrite/message-files";
import { AccessError, validId } from "@/lib/appwrite/policy";
import { checkAbuse } from "@/lib/operations/abuse";
import { applicationOrigin } from "@/lib/operations/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readPart(request: Request, length: number) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const data = new Uint8Array(length);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return offset === length ? data : null;
      if (offset + value.length > length) {
        await reader.cancel();
        return null;
      }
      data.set(value, offset);
      offset += value.length;
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== applicationOrigin(process.env))
    return new Response(null, { status: 403 });
  const abuse = await checkAbuse("write");
  if (abuse !== "allowed" && abuse !== "development")
    return new Response(null, { status: abuse === "limited" ? 429 : 503 });
  const { service, user } = await requireResident();
  const peer = request.headers.get("x-city-peer") ?? "";
  const draft = request.headers.get("x-city-draft") ?? "";
  const fileId = request.headers.get("x-city-file") ?? "";
  const mime = request.headers.get("x-city-mime") ?? "";
  const total = Number(request.headers.get("x-city-total"));
  const start = Number(request.headers.get("x-city-start"));
  const position = Number(request.headers.get("x-city-position"));
  const length = Math.min(uploadChunkBytes, total - start);
  let fileName: string;
  try {
    fileName = sanitizeFileName(
      decodeURIComponent(request.headers.get("x-city-name") ?? ""),
    );
  } catch {
    return new Response(null, { status: 400 });
  }
  if (
    !validId(peer) ||
    !validId(draft) ||
    !validId(fileId) ||
    !isAttachmentMime(mime) ||
    !Number.isInteger(position) ||
    position < 0 ||
    position >= maxAttachmentsPerMessage ||
    !validAttachmentPart(start, length, total, mime)
  )
    return new Response(null, { status: 400 });
  const data = await readPart(request, length);
  if (!data) return new Response(null, { status: 400 });
  const repo = service.repo;
  if (!repo.supportsMessageAttachments)
    return new Response(null, { status: 503 });
  if (start === 0) {
    try {
      await service.reserveMessageAttachment(peer, fileId, {
        draft_id: draft,
        file_name: fileName,
        mime,
        bytes: total,
        position,
      });
    } catch (error) {
      return new Response(null, {
        status: error instanceof AccessError ? 409 : 503,
      });
    }
  } else {
    const [left, right] = [user.id, peer].sort();
    const expectedDialogId = membershipId(left, right);
    const existing = await repo.get("message_attachments", fileId);
    if (
      !existing ||
      existing.owner_id !== user.id ||
      existing.dialog_id !== expectedDialogId ||
      existing.message_id !== draft ||
      existing.position !== position ||
      existing.bytes !== total ||
      existing.mime !== mime ||
      existing.file_name !== fileName ||
      Date.parse(existing.created_at) <= Date.now() - draftLifetimeMs ||
      existing.ready
    )
      return new Response(null, { status: 403 });
  }
  const cfg = appwriteConfig();
  if (!cfg) return new Response(null, { status: 503 });
  const storage = new Storage(apiClient());
  const discardPending = async () => {
    try {
      await storage.deleteFile({ bucketId: messageBucket, fileId });
    } catch (error) {
      if (
        !(
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 404
        )
      )
        throw error;
    }
    await repo.delete("message_attachments", fileId);
  };
  let stage = "storage-request";
  try {
    const body = new FormData();
    body.set("fileId", fileId);
    body.set(
      "file",
      new File([data], `${fileId}.${attachmentExtensionByMime[mime]}`, {
        type: mime,
      }),
    );
    const response = await fetch(
      `${cfg.endpoint}/storage/buckets/${messageBucket}/files`,
      {
        method: "POST",
        headers: {
          "X-Appwrite-Project": cfg.project,
          "X-Appwrite-Key": cfg.key,
          "Content-Range": `bytes ${start}-${start + data.length - 1}/${total}`,
          ...(start ? { "X-Appwrite-ID": fileId } : {}),
        },
        body,
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error("Storage upload failed");
    if (start + data.length === total) {
      stage = "storage-readback";
      const full = new Uint8Array(
        await storage.getFileView({ bucketId: messageBucket, fileId }),
      );
      try {
        stage = "attachment-validation";
        if (full.byteLength !== total) throw new AccessError();
        await validateAttachment(full, mime);
      } catch {
        await discardPending();
        return new Response(null, { status: 415 });
      }
      await repo.update("message_attachments", fileId, { ready: true });
    }
    return Response.json(
      { complete: start + data.length === total },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    if (process.env.NODE_ENV !== "production")
      console.error("Message attachment upload failed at", stage);
    if (start === 0) {
      try {
        await discardPending();
      } catch {}
    }
    return new Response(null, { status: 503 });
  }
}
