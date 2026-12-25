"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireResident } from "@/lib/auth";
import { validId } from "@/lib/appwrite/policy";
import { guardAction } from "@/lib/operations/abuse";

export async function claimMessageCase(form: FormData) {
  await guardAction("write", (code) => "/moderation?error=" + code);
  const { service } = await requireResident();
  if (!service.isModerator()) redirect("/feed");
  const report = form.get("report");
  if (typeof report !== "string" || !validId(report)) {
    redirect("/moderation?error=save");
  }
  try {
    await service.claimMessageReport(report);
  } catch {
    redirect("/moderation?error=save");
  }
  revalidatePath("/moderation");
  redirect("/moderation?message=claimed");
}

export async function resolveMessageCase(form: FormData) {
  await guardAction("write", (code) => "/moderation?error=" + code);
  const { service } = await requireResident();
  if (!service.isModerator()) redirect("/feed");
  const report = form.get("report");
  const outcome = form.get("outcome");
  const reason = form.get("reason");
  if (
    typeof report !== "string" ||
    !validId(report) ||
    typeof outcome !== "string" ||
    !["uphold", "warn", "dismiss"].includes(outcome) ||
    typeof reason !== "string" ||
    reason.trim().length < 5 ||
    reason.trim().length > 500
  ) {
    redirect("/moderation?error=invalid");
  }
  try {
    await service.resolveMessageReport(
      report,
      outcome as "uphold" | "warn" | "dismiss",
      reason,
    );
  } catch {
    redirect("/moderation?error=save");
  }
  revalidatePath("/moderation");
  redirect("/moderation?message=resolved");
}

export async function resolveContentCase(form: FormData) {
  await guardAction("write", (code) => "/moderation?error=" + code);
  const { service } = await requireResident();
  if (!service.isModerator()) redirect("/feed");
  const report = form.get("report");
  const decision = form.get("decision");
  const reasonRaw = form.get("reason");
  if (
    typeof report !== "string" ||
    !validId(report) ||
    typeof decision !== "string" ||
    !["hide", "dismiss"].includes(decision)
  ) {
    redirect("/moderation?error=save");
  }
  const reason = typeof reasonRaw === "string" ? reasonRaw : undefined;
  if (reason !== undefined && reason.trim().length > 500) {
    redirect("/moderation?error=invalid");
  }
  try {
    await service.resolveReport(report, decision, reason);
  } catch {
    redirect("/moderation?error=save");
  }
  revalidatePath("/", "layout");
  redirect("/moderation?message=resolved");
}
