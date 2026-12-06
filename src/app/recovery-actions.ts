"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { anonymousAccount } from "@/lib/appwrite/server";
import {
  BackendUnavailableError,
  providerCall,
} from "@/lib/appwrite/provider-boundary";
import { guardAction } from "@/lib/operations/abuse";
import { operationLog } from "@/lib/operations/log";
import {
  readRecoveryCookie,
  recoveryCookie,
  recoveryOrigin,
} from "@/lib/recovery";
import { validEmail } from "@/lib/validation";

const forgotError = (code: string) => "/forgot-password?error=" + code;
const resetError = (code: string) => "/reset-password?error=" + code;

async function guardRecovery(errorPath: (code: string) => string) {
  let origin: string;
  try {
    origin = recoveryOrigin(process.env);
  } catch {
    redirect(errorPath("unavailable"));
  }
  if ((await headers()).get("origin") !== origin)
    redirect(errorPath("invalid"));
  await guardAction("auth", errorPath);
  return origin;
}

export async function requestRecovery(form: FormData) {
  const origin = await guardRecovery(forgotError);
  const email = String(form.get("email") ?? "").trim();
  if (!validEmail(email)) redirect(forgotError("invalid"));

  // Deliver after the response so provider status and latency cannot disclose account existence.
  after(async () => {
    try {
      await providerCall(() =>
        anonymousAccount().createRecovery({
          email,
          url: new URL("/auth/recovery", origin).href,
        }),
      );
      // Provider accepted the request; this does not guarantee inbox delivery.
      operationLog("recovery_delivery", "success", "auth");
    } catch {
      // Do not expose account existence, provider errors, or email addresses.
      operationLog("recovery_delivery", "failed", "auth");
    }
  });
  redirect("/forgot-password?message=requested");
}

export async function resetPassword(form: FormData) {
  await guardRecovery(resetError);
  const jar = await cookies();
  const credentials = readRecoveryCookie(jar.get(recoveryCookie.name)?.value);
  if (!credentials) redirect(resetError("link"));
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 128)
    redirect(resetError("password"));
  if (password !== form.get("confirmPassword"))
    redirect(resetError("mismatch"));

  const clearRecovery = () =>
    jar.set({ ...recoveryCookie, value: "", maxAge: 0 });
  try {
    await providerCall(() =>
      anonymousAccount().updateRecovery({ ...credentials, password }),
    );
  } catch (error) {
    const code =
      error instanceof BackendUnavailableError ? error.code : undefined;
    if (code === 429) redirect(resetError("rate"));
    if (code === 400) redirect(resetError("password"));
    if (code === 401 || code === 404) {
      clearRecovery();
      redirect(resetError("link"));
    }
    redirect(resetError("unavailable"));
  }
  clearRecovery();
  redirect("/sign-in?message=password-reset");
}
