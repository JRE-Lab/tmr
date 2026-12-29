// Vitest global setup. Runs before each test file's imports so env.ts snapshots
// a deterministic, offline, sandboxed environment regardless of the host's
// ambient variables (CI machines may export real keys).
delete process.env.ANTHROPIC_API_KEY;
delete process.env.BATCHDATA_API_KEY;
delete process.env.DATABASE_URL;
process.env.BATCHDATA_SANDBOX = "true";
