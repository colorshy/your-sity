"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireResident } from "@/lib/auth";
import { validId } from "@/lib/appwrite/policy";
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
  if (
    typeof peer !== "string" ||
    !validId(peer) ||
    typeof body !== "string" ||
    typeof request !== "string"
  )
    return "save";
  try {
    if (!body.trim() || body.trim().length > 2000) return "invalid";
    await service.sendMessage(peer, body, request);
  } catch {
    return "save";
  }
  revalidatePath("/", "layout");
  redirect("/messages/" + peer);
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
