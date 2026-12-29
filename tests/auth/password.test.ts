import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "../../src/auth/password";

describe("password hashing (scrypt)", () => {
  it("verifies a correct password against its hash", () => {
    const hash = hashPassword("correct horse battery staple");
    expect(verifyPassword("correct horse battery staple", hash)).toBe(true);
  });

  it("rejects an incorrect password", () => {
    const hash = hashPassword("s3cret");
    expect(verifyPassword("wrong", hash)).toBe(false);
  });

  it("salts: the same password hashes differently each time", () => {
    expect(hashPassword("pw")).not.toBe(hashPassword("pw"));
  });

  it("returns false for a malformed stored hash instead of throwing", () => {
    expect(verifyPassword("pw", "not-a-valid-hash")).toBe(false);
    expect(verifyPassword("pw", "")).toBe(false);
  });
});
