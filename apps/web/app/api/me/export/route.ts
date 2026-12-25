import { NextResponse } from "next/server";
import { exportUserData } from "@air/db";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "login required" }, { status: 401 });
  return new NextResponse(JSON.stringify(await exportUserData(sql, u.id), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="my-data.json"' },
  });
}
