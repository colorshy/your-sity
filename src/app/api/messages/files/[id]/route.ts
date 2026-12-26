import { Storage } from "node-appwrite";
import { requireResident } from "@/lib/auth";
import { apiClient } from "@/lib/appwrite/server";
import { isImageAttachment, messageBucket } from "@/lib/appwrite/message-files";
import { AccessError } from "@/lib/appwrite/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { service } = await requireResident();
  let attachment;
  try {
    attachment = await service.attachmentForFile((await params).id);
  } catch (error) {
    if (error instanceof AccessError)
      return new Response(null, { status: 404 });
    throw error;
  }
  const bytes = await new Storage(apiClient()).getFileView({
    bucketId: messageBucket,
    fileId: attachment.file_id,
  });
  const disposition = isImageAttachment(attachment.mime)
    ? "inline"
    : "attachment";
  return new Response(bytes, {
    headers: {
      "Content-Type":
        attachment.mime === "text/plain"
          ? "text/plain; charset=utf-8"
          : attachment.mime,
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(attachment.file_name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
