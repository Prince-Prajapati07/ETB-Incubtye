import "dotenv/config";
import { app } from "./app.js";
import { db } from "./db.js";
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw new Error("Set JWT_SECRET to at least 32 characters");
const server = app.listen(Number(process.env.PORT || 3001), () =>
  console.log("API listening"),
);
async function stop() {
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
