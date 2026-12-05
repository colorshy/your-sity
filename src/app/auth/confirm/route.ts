import { NextResponse, type NextRequest } from "next/server";
import { checkAbuse } from "@/lib/operations/abuse";
import { applicationOrigin } from "@/lib/operations/config";
import { validId } from "@/lib/appwrite/policy";
import { anonymousAccount } from "@/lib/appwrite/server";
export async function GET(request: NextRequest) {
  const abuse = await checkAbuse("auth");
  if (abuse === "limited" || abuse === "unavailable")
    return Response.json(
      { status: "unavailable" },
      {
        status: abuse === "limited" ? 429 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  let base: string;
  try {
    base = applicationOrigin(process.env);
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
  const userId = request.nextUrl.searchParams.get("userId"),
    secret = request.nextUrl.searchParams.get("secret");
  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, base));
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  if (userId && validId(userId) && secret && secret.length <= 512) {
    try {
      await anonymousAccount().updateVerification({ userId, secret });
      return redirectTo("/profile?message=verified");
    } catch {}
  }
  return redirectTo("/sign-in?error=verification");
}
