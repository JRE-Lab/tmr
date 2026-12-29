// src/commands/hash-password.ts
// Generate a scrypt password hash for AUTH_PASSWORD_HASH in .env.
//   npm run hash-password -- "your password"
// Prints the hash only — the plaintext never touches disk or the repo.

import { hashPassword } from "../auth/password";

const plain = process.argv[2];
if (!plain) {
  // eslint-disable-next-line no-console
  console.error('Usage: npm run hash-password -- "your password"');
  process.exit(1);
}
// eslint-disable-next-line no-console
console.log(hashPassword(plain));
