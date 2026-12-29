// src/auth/token.ts
// Compact stateless session token: base64url(payload).base64url(HMAC-SHA256).
// Self-contained (node:crypto only) — no jsonwebtoken dependency. The signature
// covers the payload; verification is constant-time and checks expiry. Time is
// passed in (seconds) so it is deterministic and testable.

import { createHmac, timingSafeEqual } from "node:crypto";

export interface TokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signToken(sub: string, secret: string, ttlSec: number, nowSec: number): string {
  const payload: TokenPayload = { sub, iat: nowSec, exp: nowSec + ttlSec };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifyToken(token: string, secret: string, nowSec: number): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];

  const expected = sign(body, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
  } catch {
    return null;
  }
  if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
  if (payload.exp < nowSec) return null;
  return payload;
}
