import "dotenv/config";
import { openSync, closeSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const backend = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const url = process.env.DATABASE_URL;
if (!url?.startsWith("file:"))
  throw new Error("Set DATABASE_URL to a SQLite file URL in backend/.env");
const file = url.slice(5);
closeSync(openSync(resolve(backend, "prisma", file), "a"));
execFileSync(
  resolve(backend, "../node_modules/.bin/prisma"),
  ["migrate", "deploy"],
  { cwd: backend, stdio: "inherit", env: process.env },
);
