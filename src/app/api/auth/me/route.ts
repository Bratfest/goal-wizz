import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  const result = await requireAuth(request);
  if (!result.authenticated) return result.response;

  return NextResponse.json({
    user: result.user,
  });
}
