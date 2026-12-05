import "server-only";
import { checkRateLimit } from "@vercel/firewall";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { enforceLimit, type AbuseKind } from "./abuse-policy";
import { trustedDeploymentHost } from "./config";
import { recoveryCookie } from "@/lib/recovery";
import { operationLog } from "./log";
export async function checkAbuse(kind: AbuseKind) {
  const production = process.env.NODE_ENV === "production";
  const rule =
    kind === "auth"
      ? process.env.VERCEL_AUTH_RATE_LIMIT_ID
      : process.env.VERCEL_WRITE_RATE_LIMIT_ID;
  const result = await enforceLimit(
    { production, vercel: process.env.VERCEL === "1", rule },
    async (id) => {
      const requestHeaders = new Headers(await headers());
      // The SDK forwards request headers. Never derive the destination host from an incoming Host header.
      const host = trustedDeploymentHost(process.env);
      requestHeaders.set("host", host);
      const cookie = requestHeaders.get("cookie");
      if (cookie) {
        requestHeaders.set(
          "cookie",
          cookie
            .split(";")
            .filter(
              (part) => !part.trimStart().startsWith(recoveryCookie.name + "="),
            )
            .join(";"),
        );
      }
      return checkRateLimit(id, { headers: requestHeaders, timeout: 2000 });
    },
  );
  operationLog("abuse_check", result, kind);
  return result;
}
export async function guardAction(
  kind: AbuseKind,
  errorPath = (code: "rate" | "unavailable") => "/sign-in?error=" + code,
) {
  const result = await checkAbuse(kind);
  if (result === "limited") redirect(errorPath("rate"));
  if (result === "unavailable") redirect(errorPath("unavailable"));
}
