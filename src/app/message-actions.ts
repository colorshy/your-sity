"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireResident } from "@/lib/auth";
import { validId } from "@/lib/appwrite/policy";
import { guardAction } from "@/lib/operations/abuse";

async function messageAction(form: FormData, operation: "send" | "read") {
  const peer = form.get("peer");
  if (typeof peer !== "string" || !validId(peer)) redirect("/messages");
  const path = "/messages/" + peer;
  await guardAction("write", (code) => path + "?error=" + code);
  const { service } = await requireResident();
  try {
    const request = form.get("request");
    if (typeof request !== "string") throw new Error();
    if (operation === "send") {
      const body = form.get("body");
      if (typeof body !== "string") throw new Error();
      await service.sendMessage(peer, body, request);
    } else {
      await service.readMessages(peer, request);
    }
  } catch {
    redirect(path + "?error=save");
  }
  revalidatePath("/", "layout");
  redirect(path);
}

export async function sendMessage(form: FormData) {
  await messageAction(form, "send");
}

export async function readMessages(form: FormData) {
  await messageAction(form, "read");
}
