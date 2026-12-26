"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Storage } from "node-appwrite";
import { requireResident } from "@/lib/auth";
import { apiClient } from "@/lib/appwrite/server";
import { messageBucket } from "@/lib/appwrite/message-files";
import { AccessError, validId } from "@/lib/appwrite/policy";
import { checkAbuse, guardAction } from "@/lib/operations/abuse";

export async function sendMessage(
  _previous: "rate" | "unavailable" | "invalid" | "save" | null,
  form: FormData,
): Promise<"rate" | "unavailable" | "invalid" | "save" | null> {
  const limit = await checkAbuse("write");
  if (limit === "limited") return "rate";
  if (limit === "unavailable") return "unavailable";
  const { service } = await requireResident();
  const peer = form.get("peer");
  const body = form.get("body");
  const request = form.get("request");
  const replyTo = form.get("reply_to");
  const draft = form.get("draft");
  if (
    typeof peer !== "string" ||
    !validId(peer) ||
    typeof body !== "string" ||
    typeof request !== "string" ||
    (replyTo !== null && typeof replyTo !== "string") ||
    (draft !== null && typeof draft !== "string")
  )
    return "save";
  const replyToId = replyTo?.trim() || undefined;
  const draftId = draft?.trim() || undefined;
  if ((replyToId && !validId(replyToId)) || (draftId && !validId(draftId)))
    return "invalid";
  try {
    const trimmed = body.trim();
    if ((!draftId && !trimmed) || trimmed.length > 2000) return "invalid";
    await service.sendMessage(peer, body, request, { replyToId, draftId });
  } catch {
    return "save";
  }
  revalidatePath("/", "layout");
  redirect("/messages/" + peer);
}

export async function editMessageAction(form: FormData) {
  const peer = form.get("peer");
  if (typeof peer !== "string" || !validId(peer)) redirect("/messages");
  const path = "/messages/" + peer;
  await guardAction("write", (code) => path + "?error=" + code);
  const { service } = await requireResident();
  const message = form.get("message");
  const body = form.get("body");
  if (
    typeof message !== "string" ||
    !validId(message) ||
    typeof body !== "string" ||
    body.trim().length > 2000
  )
    redirect(path + "?error=invalid");
  try {
    await service.editMessage(peer, message, body);
  } catch (error) {
    if (error instanceof AccessError && error.message === "Invalid input")
      redirect(path + "?error=invalid");
    redirect(path + "?error=save");
  }
  revalidatePath("/", "layout");
  redirect(path + "?message=edited");
}

export async function deleteMessageAction(form: FormData) {
  const peer = form.get("peer");
  if (typeof peer !== "string" || !validId(peer)) redirect("/messages");
  const path = "/messages/" + peer;
  await guardAction("write", (code) => path + "?error=" + code);
  const { service } = await requireResident();
  const message = form.get("message");
  if (typeof message !== "string" || !validId(message))
    redirect(path + "?error=save");
  let deletedFileIds: string[];
  try {
    ({ deletedFileIds } = await service.deleteMessage(peer, message));
  } catch {
    redirect(path + "?error=save");
  }
  if (deletedFileIds.length) {
    try {
      const storage = new Storage(apiClient());
      for (const fileId of deletedFileIds) {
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
          ) {
            // Post-commit best-effort cleanup; message is already soft-deleted and attachment marked ready=false.
          }
        }
      }
    } catch {}
  }
  revalidatePath("/", "layout");
  redirect(path + "?message=deleted");
}

export async function readMessages(form: FormData) {
  const peer = form.get("peer");
  if (typeof peer !== "string" || !validId(peer)) redirect("/messages");
  const path = "/messages/" + peer;
  await guardAction("write", (code) => path + "?error=" + code);
  const { service } = await requireResident();
  try {
    const request = form.get("request");
    if (typeof request !== "string") throw new Error();
    await service.readMessages(peer, request);
  } catch {
    redirect(path + "?error=save");
  }
  revalidatePath("/", "layout");
  redirect(path);
}
