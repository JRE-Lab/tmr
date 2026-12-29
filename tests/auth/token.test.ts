import { describe, it, expect } from "vitest";
import { signToken, verifyToken } from "../../src/auth/token";

const SECRET = "test-secret-please-change";
const NOW = 1_750_000_000; // fixed seconds

describe("signed tokens (HMAC-SHA256)", () => {
  it("round-trips a valid token and returns its subject", () => {
    const token = signToken("admin", SECRET, 3600, NOW);
    const payload = verifyToken(token, SECRET, NOW);
    expect(payload?.sub).toBe("admin");
    expect(payload?.exp).toBe(NOW + 3600);
  });

  it("rejects a token signed with a different secret", () => {
    const token = signToken("admin", SECRET, 3600, NOW);
    expect(verifyToken(token, "other-secret", NOW)).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = signToken("admin", SECRET, 3600, NOW);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "root", iat: NOW, exp: NOW + 3600 })).toString("base64url");
    expect(verifyToken(`${forged}.${sig}`, SECRET, NOW)).toBeNull();
    expect(body).toBeDefined();
  });

  it("rejects an expired token", () => {
    const token = signToken("admin", SECRET, 3600, NOW);
    expect(verifyToken(token, SECRET, NOW + 3601)).toBeNull();
  });

  it("rejects a structurally invalid token", () => {
    expect(verifyToken("garbage", SECRET, NOW)).toBeNull();
    expect(verifyToken("", SECRET, NOW)).toBeNull();
  });
});
