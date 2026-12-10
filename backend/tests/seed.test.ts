import { beforeEach, it, expect } from "vitest";
import bcrypt from "bcrypt";
import { reset } from "./helpers.js";
import { db } from "../src/db.js";
import { seed } from "../prisma/seed-data.js";
beforeEach(reset);
it("seeds two demo accounts and six upcoming events idempotently", async () => {
  const start = Date.now();
  await seed();
  await seed();
  expect(await db.user.count()).toBe(2);
  const users = await db.user.findMany({ orderBy: { email: "asc" } });
  expect(users.map((u) => [u.email, u.role])).toEqual([
    ["admin@demo.local", "admin"],
    ["user@demo.local", "user"],
  ]);
  expect(await bcrypt.compare("Admin@123", users[0].passwordHash)).toBe(true);
  expect(await bcrypt.compare("User@123", users[1].passwordHash)).toBe(true);
  const events = await db.event.findMany();
  expect(events).toHaveLength(6);
  expect(new Set(events.map((e) => e.category)).size).toBe(4);
  expect(events.filter((e) => e.seatsAvailable === 0)).toHaveLength(1);
  expect(
    events.every(
      (e) =>
        e.startsAt.getTime() >= start + 3 * 86400000 &&
        e.startsAt.getTime() <= Date.now() + 30 * 86400000,
    ),
  ).toBe(true);
});
it("preserves existing inventory and booked event dates on reseed", async () => {
  await seed();
  const e = await db.event.findFirstOrThrow({
    where: { seatsAvailable: { gt: 0 } },
  });
  const u = await db.user.findFirstOrThrow();
  await db.booking.create({
    data: {
      userId: u.id,
      eventId: e.id,
      tickets: 1,
      totalPrice: e.ticketPrice,
    },
  });
  await db.event.update({ where: { id: e.id }, data: { seatsAvailable: 2 } });
  await seed();
  const after = await db.event.findUniqueOrThrow({ where: { id: e.id } });
  expect(after.seatsAvailable).toBe(2);
  expect(after.startsAt).toEqual(e.startsAt);
});
