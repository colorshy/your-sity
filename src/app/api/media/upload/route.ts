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
import { draftLifetimeMs } from "@/lib/appwrite/media-limits";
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
  const draft = request.headers.get("x-city-draft") ?? "";
  const fileId = request.headers.get("x-city-file") ?? "";
  const mime = request.headers.get("x-city-mime") ?? "";
  const total = Number(request.headers.get("x-city-total"));
  const start = Number(request.headers.get("x-city-start"));
  const position = Number(request.headers.get("x-city-position"));
  const length = Math.min(uploadChunkBytes, total - start);
  if (
    !validId(draft) ||
    !validId(fileId) ||
    !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
    !Number.isInteger(position) ||
    position < 0 ||
    position > 3 ||
    !validUploadPart(start, length, total)
  )
    return new Response(null, { status: 400 });
  const data = await readPart(request, length);
  if (!data) return new Response(null, { status: 400 });
  const repo = service.repo;
  if (start === 0) {
    try {
      await service.reserveMedia(fileId, {
        post_id: draft,
        file_id: fileId,
        position,
        mime,
        bytes: total,
      });
    } catch (error) {
      return new Response(null, {
        status: error instanceof AccessError ? 409 : 503,
      });
    }
  } else {
    const existing = await repo.get("post_media", fileId);
    if (
      !existing ||
      existing.owner_id !== user.id ||
      existing.post_id !== draft ||
      existing.position !== position ||
      existing.bytes !== total ||
      existing.mime !== mime ||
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
      await storage.deleteFile({ bucketId: mediaBucket, fileId });
    } catch (error) {
      if (!(
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 404
      ))
        throw error;
    }
    await repo.delete("post_media", fileId);
  };
  let stage = "storage-request";
  try {
    const body = new FormData();
    body.set("fileId", fileId);
    body.set(
      "file",
      new File(
        [data],
        fileId +
          (
            {
              "image/jpeg": ".jpg",
              "image/png": ".png",
              "image/webp": ".webp",
            } as Record<string, string>
          )[mime],
        { type: mime },
      ),
    );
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
    if (start + data.length === total) {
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
      await repo.update("post_media", fileId, { ready: true });
    }
    return Response.json(
      { complete: start + data.length === total },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    if (process.env.NODE_ENV !== "production")
      console.error("Media upload failed at", stage);
    if (start === 0) {
      try {
        await discardPending();
      } catch {}
    }
    return new Response(null, { status: 503 });
  }
}
