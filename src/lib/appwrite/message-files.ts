import { AccessError } from "./policy";
import { validateImage } from "./media";
import { maxImageBytes, uploadChunkBytes } from "./media-limits";
export { uploadChunkBytes, draftLifetimeMs } from "./media-limits";

export const messageBucket = "your-city-message-files";
export const maxAttachmentBytes = maxImageBytes;
export const maxAttachmentsPerMessage = 4;
export const allowedAttachmentExtensions = [
  "jpg",
  "png",
  "webp",
  "pdf",
  "txt",
] as const;
export type AttachmentMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/pdf"
  | "text/plain";
export const attachmentExtensionByMime: Record<
  AttachmentMime,
  (typeof allowedAttachmentExtensions)[number]
> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
};

export function isAttachmentMime(mime: string): mime is AttachmentMime {
  return Object.hasOwn(attachmentExtensionByMime, mime);
}

export function isImageAttachment(mime: string): boolean {
  return mime === "image/jpeg" || mime === "image/png" || mime === "image/webp";
}

function truncateSafe(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  let end = maxLength;
  const code = value.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return value.slice(0, end);
}

export function sanitizeFileName(raw: string): string {
  const normalized = raw.trim().normalize("NFC");
  const withoutPath = normalized.slice(
    Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\")) + 1,
  );
  const cleaned = withoutPath
    .replace(/[\u0000-\u001f\u007f]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..")
    throw new AccessError("Invalid file name");
  if (cleaned.length <= 120) return cleaned;
  const dot = cleaned.lastIndexOf(".");
  if (dot > 0) {
    const ext = cleaned.slice(dot);
    if (ext.length <= 16 && ext.length < 120) {
      return truncateSafe(cleaned.slice(0, dot), 120 - ext.length) + ext;
    }
  }
  return truncateSafe(cleaned, 120);
}

export async function validateAttachment(
  bytes: Uint8Array,
  declaredMime: string,
): Promise<AttachmentMime> {
  if (isImageAttachment(declaredMime)) {
    return await validateImage(bytes, declaredMime);
  }
  if (declaredMime === "application/pdf") {
    if (
      bytes.length < 16 ||
      bytes.length > maxAttachmentBytes ||
      bytes[0] !== 0x25 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x44 ||
      bytes[3] !== 0x46 ||
      bytes[4] !== 0x2d
    )
      throw new AccessError("Invalid PDF content");
    const tail = Buffer.from(bytes.subarray(Math.max(0, bytes.length - 2048)));
    if (!tail.includes("%%EOF")) throw new AccessError("Invalid PDF content");
    return "application/pdf";
  }
  if (declaredMime === "text/plain") {
    if (
      bytes.length < 1 ||
      bytes.length > maxAttachmentBytes ||
      bytes.includes(0)
    )
      throw new AccessError("Invalid text content");
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new AccessError("Invalid text content");
    }
    return "text/plain";
  }
  throw new AccessError("Unsupported attachment format");
}

export function validAttachmentPart(
  start: number,
  length: number,
  total: number,
  mime: string,
): boolean {
  if (!isAttachmentMime(mime)) return false;
  const minTotal = mime === "text/plain" ? 1 : 16;
  return (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(length) &&
    Number.isSafeInteger(total) &&
    start >= 0 &&
    length > 0 &&
    length <= uploadChunkBytes &&
    total <= maxAttachmentBytes &&
    total >= minTotal &&
    start < total &&
    start + length <= total &&
    (start === 0 || start === uploadChunkBytes)
  );
}
