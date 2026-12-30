import { Storage } from "node-appwrite";
import { requireResident } from "@/lib/auth";
import { apiClient } from "@/lib/appwrite/server";
import { mediaBucket } from "@/lib/appwrite/media";
import { AccessError } from "@/lib/appwrite/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service } = await requireResident();
  let cover;
  try {
    cover = await service.eventCover((await params).id);
  } catch (error) {
    if (error instanceof AccessError)
      return new Response(null, { status: 404 });
    throw error;
  }
  const bytes = await new Storage(apiClient()).getFileView({
    bucketId: mediaBucket,
    fileId: cover.fileId,
  });
  return new Response(bytes, {
    headers: {
      "Content-Type": cover.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
