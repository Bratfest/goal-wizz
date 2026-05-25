import { SignJWT, jwtVerify, JWTPayload } from "jose";

export interface TokenPayload extends JWTPayload {
  id: string;
  email: string;
  tier: string;
  isAdmin: boolean;
}

function getSecret(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET || "dev-secret";
  return new TextEncoder().encode(secret);
}

export async function sign(payload: Omit<TokenPayload, keyof JWTPayload>): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret());
}

export async function verify(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as unknown as TokenPayload;
  } catch {
    return null;
  }
}
