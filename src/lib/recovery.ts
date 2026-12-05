import {
  isolatedProjectId,
  resolveAppwriteConfig,
} from "@/lib/appwrite/config";
import { validId } from "@/lib/appwrite/policy";
import {
  applicationOrigin,
  trustedDeploymentHost,
} from "@/lib/operations/config";

export function recoveryOrigin(env: Record<string, string | undefined>) {
  if (resolveAppwriteConfig(env)?.project !== isolatedProjectId)
    throw new Error("Isolated recovery target required");
  return env.NODE_ENV === "production"
    ? "https://" + trustedDeploymentHost(env)
    : applicationOrigin(env);
}

export function recoveryCredentials(userId: unknown, secret: unknown) {
  if (
    typeof userId !== "string" ||
    !validId(userId) ||
    typeof secret !== "string" ||
    !secret ||
    secret.length > 256
  )
    return null;
  return { userId, secret };
}

export function readRecoveryCookie(value: string | undefined) {
  if (!value) return null;
  try {
    const pair: unknown = JSON.parse(value);
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    return recoveryCredentials(pair[0], pair[1]);
  } catch {
    return null;
  }
}

export const recoveryCookie = {
  name:
    process.env.NODE_ENV === "production"
      ? "__Secure-your-city-recovery"
      : "your-city-recovery",
  path: "/reset-password",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 3600,
};
