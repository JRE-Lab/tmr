// src/server/main.ts
// Server entrypoint: seed from the sandbox run, serve the API + the built SPA
// (web/dist) with SPA history fallback. Falls back to the vanilla public/ page
// if the SPA hasn't been built. `npm run serve` (or the Docker image) runs this.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import fastifyStatic from "@fastify/static";
import { buildServer } from "./app";
import { bootstrapStore } from "./seed";
import { authConfig, env, isDbInMemory } from "../env";
import { createRunStore } from "../db/runs";
import { createOutcomeStore } from "../outcomes/store";
import { ensureSchema } from "../db/client";

async function main() {
  // Durable persistence when DATABASE_URL is set: create the schema, reuse the
  // store's runs across restarts, and keep outcome labels in their own table.
  if (env.DATABASE_URL) await ensureSchema(env.DATABASE_URL);
  const store = await createRunStore(env.DATABASE_URL);
  const outcomes = await createOutcomeStore(env.DATABASE_URL);
  const startedAt = new Date().toISOString();
  const runId = await bootstrapStore(store, startedAt);
  const run = await store.getRun(runId);
  const auth = authConfig();
  const app = buildServer({ store, runId, outcomes, auth });

  const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const webDist = join(projectRoot, "web", "dist");
  const isSpa = existsSync(join(webDist, "index.html"));
  const staticRoot = isSpa ? webDist : join(projectRoot, "public");
  await app.register(fastifyStatic, { root: staticRoot });

  // SPA history fallback: a non-/api GET that doesn't match a file serves index.html.
  app.setNotFoundHandler((req, reply) => {
    if (req.method === "GET" && !req.url.startsWith("/api")) {
      return reply.sendFile("index.html");
    }
    reply.code(404).send({ error: "not found" });
  });

  const port = Number(process.env.PORT ?? 3020);
  // Local only unless HOST says otherwise: sign-in is off until it is configured.
  const host = process.env.HOST ?? "127.0.0.1";
  await app.listen({ port, host });
  // eslint-disable-next-line no-console
  console.log(
    `TMR ${isSpa ? "SPA" : "static page"} + API on http://${host}:${port} — ` +
      `${run?.scored ?? 0} leads (${run?.dataMode ?? "?"}); db ${isDbInMemory() ? "in-memory" : "postgres"}; auth ${auth ? "ON" : "OFF"}`,
  );
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
