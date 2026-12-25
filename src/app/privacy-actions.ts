"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireResident } from "@/lib/auth";
import { validId } from "@/lib/appwrite/policy";
import type { DmPolicy } from "@/lib/appwrite/types";
import { guardAction } from "@/lib/operations/abuse";

const DM_POLICIES = new Set(["everyone", "friends", "nobody"]);
const REPORT_CATEGORIES = new Set([
  "spam",
  "harassment",
  "threats",
  "scam",
  "other",
]);

export async function updatePrivacyPreferences(form: FormData) {
  await guardAction("write", (code) => "/profile/privacy?error=" + code);
  const { service } = await requireResident();
  const dmPolicy = form.get("dm_policy");
  if (typeof dmPolicy !== "string" || !DM_POLICIES.has(dmPolicy)) {
    redirect("/profile/privacy?error=invalid");
  }
  const readReceiptsRaw = form.get("read_receipts");
  const readReceipts = readReceiptsRaw === "on" || readReceiptsRaw === "true";
  try {
    await service.updatePreferences(dmPolicy as DmPolicy, readReceipts);
  } catch {
    redirect("/profile/privacy?error=save");
  }
  revalidatePath("/");
  revalidatePath("/profile");
  revalidatePath("/profile/privacy");
  revalidatePath("/people");
  revalidatePath("/messages", "layout");
  redirect("/profile/privacy?message=saved");
}

export async function unblockResident(form: FormData) {
  await guardAction("write", (code) => "/profile/privacy?error=" + code);
  const { service } = await requireResident();
  const target = form.get("target");
  if (typeof target !== "string" || !validId(target)) {
    redirect("/profile/privacy?error=save");
  }
  try {
    await service.connection(target, "block", false);
  } catch {
    redirect("/profile/privacy?error=save");
  }
  revalidatePath("/profile/privacy");
  revalidatePath("/profile");
  revalidatePath("/messages", "layout");
  revalidatePath("/people");
  revalidatePath("/feed");
  redirect("/profile/privacy?message=unblocked");
}

export async function unmuteResident(form: FormData) {
  await guardAction("write", (code) => "/profile/privacy?error=" + code);
  const { service } = await requireResident();
  const target = form.get("target");
  if (typeof target !== "string" || !validId(target)) {
    redirect("/profile/privacy?error=save");
  }
  try {
    await service.connection(target, "mute", false);
  } catch {
    redirect("/profile/privacy?error=save");
  }
  revalidatePath("/profile/privacy");
  revalidatePath("/profile");
  revalidatePath("/messages", "layout");
  revalidatePath("/people");
  revalidatePath("/feed");
  redirect("/profile/privacy?message=unmuted");
}

export async function reportPrivateMessage(form: FormData) {
  const peer = form.get("peer");
  if (typeof peer !== "string" || !validId(peer)) redirect("/messages");
  const path = "/messages/" + peer;
  await guardAction("write", (code) => path + "?error=" + code);
  const { service } = await requireResident();
  const messageId = form.get("message");
  const category = form.get("category");
  const descriptionRaw = form.get("description");
  if (
    typeof messageId !== "string" ||
    !validId(messageId) ||
    typeof category !== "string" ||
    !REPORT_CATEGORIES.has(category)
  ) {
    redirect(path + "?error=invalid");
  }
  const description =
    typeof descriptionRaw === "string" ? descriptionRaw : undefined;
  if (description !== undefined && description.trim().length > 1000) {
    redirect(path + "?error=invalid");
  }
  let duplicate = false;
  try {
    const result = await service.reportMessage(
      peer,
      messageId,
      category,
      description,
    );
    duplicate = result.duplicate;
  } catch {
    redirect(path + "?error=save");
  }
  revalidatePath("/moderation");
  redirect(path + (duplicate ? "?message=already_reported" : "?message=reported"));
}
