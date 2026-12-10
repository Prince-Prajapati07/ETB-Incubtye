import { openSync, closeSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { afterAll } from "vitest";
process.env.DATABASE_URL = "file:./test.db";
process.env.JWT_SECRET = "test-only-secret-at-least-32-characters";
closeSync(openSync("prisma/test.db", "a"));
execFileSync("../node_modules/.bin/prisma", ["migrate", "deploy"], {
  env: process.env,
  stdio: "ignore",
});
afterAll(async () => {
  const { db } = await import("../src/db.js");
  await db.$disconnect();
});
