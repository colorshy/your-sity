import { NextResponse, type NextRequest } from "next/server";
import {
  recoveryCookie,
  recoveryCredentials,
  recoveryOrigin,
} from "@/lib/recovery";

export function GET(request: NextRequest) {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  };
  let origin: string;
  try {
    origin = recoveryOrigin(process.env);
  } catch {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers },
    );
  }

  const ids = request.nextUrl.searchParams.getAll("userId");
  const secrets = request.nextUrl.searchParams.getAll("secret");
  const credentials =
    ids.length === 1 && secrets.length === 1
      ? recoveryCredentials(ids[0], secrets[0])
      : null;
  const response = NextResponse.redirect(
    new URL(
      credentials ? "/reset-password" : "/reset-password?error=link",
      origin,
    ),
    { status: 303, headers },
  );
  if (credentials) {
    response.cookies.set({
      ...recoveryCookie,
      value: JSON.stringify([credentials.userId, credentials.secret]),
    });
  }
  return response;
}
