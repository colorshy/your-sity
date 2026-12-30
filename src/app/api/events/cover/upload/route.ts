import { Storage } from "node-appwrite";
import { requireResident } from "@/lib/auth";
import { appwriteConfig } from "@/lib/appwrite/config";
import { apiClient } from "@/lib/appwrite/server";
import {
  mediaBucket,
  uploadChunkBytes,
  validUploadPart,
  validateImage,
} from "@/lib/appwrite/media";
import { AccessError, validId } from "@/lib/appwrite/policy";
import { eventCoverFileId } from "@/lib/appwrite/service";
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
  if (!service.repo.supportsEvents)
    return new Response(null, { status: 404 });
  const draft = request.headers.get("x-city-draft") ?? "";
  const mime = request.headers.get("x-city-mime") ?? "";
  const total = Number(request.headers.get("x-city-total"));
  const start = Number(request.headers.get("x-city-start"));
  const length = Math.min(uploadChunkBytes, total - start);
  if (
    !validId(draft) ||
    !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
    !validUploadPart(start, length, total)
  )
    return new Response(null, { status: 400 });
  const data = await readPart(request, length);
  if (!data) return new Response(null, { status: 400 });
  const fileId = eventCoverFileId(user.id, draft);
  const cfg = appwriteConfig();
  if (!cfg) return new Response(null, { status: 503 });
  const storage = new Storage(apiClient());
  const discardPending = async () => {
    try {
      await storage.deleteFile({ bucketId: mediaBucket, fileId });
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
  };
  let stage = "storage-request";
  try {
    const ext = (
      {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
      } as Record<string, string>
    )[mime];
    const body = new FormData();
    body.set("fileId", fileId);
    body.set("file", new File([data], fileId + ext, { type: mime }));
    const response = await fetch(
      `${cfg.endpoint}/storage/buckets/${mediaBucket}/files`,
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
    const complete = start + data.length === total;
    if (complete) {
      stage = "storage-readback";
      const full = new Uint8Array(
        await storage.getFileView({ bucketId: mediaBucket, fileId }),
      );
      try {
        stage = "image-validation";
        if (full.byteLength !== total) throw new AccessError();
        await validateImage(full, mime);
      } catch {
        await discardPending();
        return new Response(null, { status: 415 });
      }
    }
    return Response.json(
      { complete, fileId, mime },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    if (process.env.NODE_ENV !== "production")
      console.error("Event cover upload failed at", stage);
    if (start === 0) {
      try {
        await discardPending();
      } catch {}
    }
    return new Response(null, { status: 503 });
  }
}
