import "dotenv/config";
import { seed } from "./seed-data.js";
import { db } from "../src/db.js";
try {
  await seed();
  console.log("Demo data ready");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
