import request from "supertest";
import jwt from "jsonwebtoken";
import { db } from "../src/db.js";
import { app } from "../src/app.js";
export const api = request(app);
export async function reset() {
  await db.booking.deleteMany();
  await db.event.deleteMany();
  await db.user.deleteMany();
}
export async function user(role = "user") {
  const u = await db.user.create({
    data: {
      name: "Test",
      email: Math.random() + "@test.local",
      passwordHash: "unused",
      role,
    },
  });
  return { id: u.id, token: jwt.sign({ sub: u.id }, process.env.JWT_SECRET!) };
}
export const eventData = (overrides = {}) => ({
  code: " LIVE ",
  name: "Live music",
  venue: "City Hall",
  category: "concert",
  startsAt: new Date(Date.now() + 86400000).toISOString(),
  ticketPrice: 500,
  seatsAvailable: 5,
  ...overrides,
});
export async function event(overrides = {}) {
  return db.event.create({
    data: { ...eventData(), code: "LIVE", ...overrides },
  });
}
