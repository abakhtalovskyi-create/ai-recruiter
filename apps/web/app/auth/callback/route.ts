import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/auth";

/** Magic-link landing: swap the one-time code for a session cookie. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/app", req.url));
  }
  return NextResponse.redirect(new URL("/login?error=send", req.url));
}
