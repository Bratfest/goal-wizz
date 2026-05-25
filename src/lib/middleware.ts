import { NextRequest, NextResponse } from "next/server";
import { verify } from "./jwt";

export interface AuthenticatedUser {
  id: string;
  email: string;
  tier: string;
  isAdmin: boolean;
  advanceVisibilityMinutes: number;
}

export function getAdvanceVisibility(tier: string, isAdmin: boolean): number {
  if (isAdmin) return Infinity;
  switch (tier) {
    case "premium":
      return Infinity;
    case "free":
      return 10;
    case "public":
    default:
      return 5;
  }
}

export function getMaxTrackedMatches(tier: string, isAdmin: boolean): number {
  if (isAdmin) return Infinity;
  switch (tier) {
    case "premium":
    case "free":
      return Infinity;
    case "public":
    default:
      return 1;
  }
}

export async function getAuthenticatedUser(
  request: NextRequest
): Promise<AuthenticatedUser | null> {
  let token: string | null = null;

  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.slice(7);
  }

  if (!token) {
    token = request.cookies.get("auth-token")?.value ?? null;
  }

  if (!token) return null;

  const payload = await verify(token);
  if (!payload) return null;

  return {
    id: payload.id,
    email: payload.email,
    tier: payload.tier,
    isAdmin: payload.isAdmin,
    advanceVisibilityMinutes: getAdvanceVisibility(payload.tier, payload.isAdmin),
  };
}

export async function requireAuth(
  request: NextRequest
): Promise<
  | { authenticated: true; user: AuthenticatedUser }
  | { authenticated: false; response: NextResponse }
> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      authenticated: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  return { authenticated: true, user };
}

export async function requireAdmin(
  request: NextRequest
): Promise<
  | { authenticated: true; user: AuthenticatedUser }
  | { authenticated: false; response: NextResponse }
> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return {
      authenticated: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  if (!user.isAdmin) {
    return {
      authenticated: false,
      response: NextResponse.json(
        { error: "Admin access required" },
        { status: 403 }
      ),
    };
  }
  return { authenticated: true, user };
}

export function publicAccess(): AuthenticatedUser {
  return {
    id: "",
    email: "",
    tier: "public",
    isAdmin: false,
    advanceVisibilityMinutes: getAdvanceVisibility("public", false),
  };
}
