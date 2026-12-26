import { NextResponse, type NextRequest } from "next/server";

/** Old magic-link landing (Supabase). Login is now email + password. */
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/login", req.url));
}
