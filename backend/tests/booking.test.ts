import { beforeEach, it, expect } from "vitest";
import { api, reset, user, event } from "./helpers.js";
import { db } from "../src/db.js";
beforeEach(reset);
it("books tickets atomically at the current price and scopes booking history", async () => {
  const u = await user(),
    other = await user(),
    e = await event();
  const r = await api
    .post("/api/events/" + e.id + "/book")
    .auth(u.token, { type: "bearer" })
    .send({ tickets: 2 });
  expect(r.status).toBe(201);
  expect(r.body).toMatchObject({
    tickets: 2,
    totalPrice: 1000,
    status: "confirmed",
  });
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(3);
  await db.event.update({ where: { id: e.id }, data: { ticketPrice: 900 } });
  const list = await api
    .get("/api/bookings/me")
    .auth(u.token, { type: "bearer" });
  expect(list.body[0].totalPrice).toBe(1000);
  expect(list.body[0].event.name).toBe(e.name);
  expect(list.body[0].user).toBeUndefined();
  expect(
    (await api.get("/api/bookings/me").auth(other.token, { type: "bearer" }))
      .body,
  ).toEqual([]);
});
it("rejects invalid ticket quantities without changing seats", async () => {
  const u = await user(),
    e = await event();
  for (const tickets of [0, -1, 1.5, 6, "2", null]) {
    const r = await api
      .post("/api/events/" + e.id + "/book")
      .auth(u.token, { type: "bearer" })
      .send({ tickets });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBeTruthy();
    expect(
      (await db.event.findUniqueOrThrow({ where: { id: e.id } }))
        .seatsAvailable,
    ).toBe(5);
  }
  expect(await db.booking.count()).toBe(0);
});
it("rejects started, sold-out and nonexistent events", async () => {
  const u = await user(),
    past = await event({ startsAt: new Date(0) }),
    sold = await event({ code: "SOLD", seatsAvailable: 0 });
  for (const e of [past, sold])
    expect(
      (
        await api
          .post("/api/events/" + e.id + "/book")
          .auth(u.token, { type: "bearer" })
          .send({ tickets: 1 })
      ).status,
    ).toBe(400);
  expect(
    (
      await api
        .post("/api/events/missing/book")
        .auth(u.token, { type: "bearer" })
        .send({ tickets: 1 })
    ).status,
  ).toBe(404);
});
it("does not oversell under parallel requests", async () => {
  const u = await user(),
    e = await event({ seatsAvailable: 1 });
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      api
        .post("/api/events/" + e.id + "/book")
        .auth(u.token, { type: "bearer" })
        .send({ tickets: 1 }),
    ),
  );
  expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  expect(results.every((r) => [201, 400, 409].includes(r.status))).toBe(true);
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(0);
  expect(await db.booking.count()).toBe(1);
});
it("adds positive whole seats only to upcoming existing events", async () => {
  const a = await user("admin"),
    e = await event();
  expect(
    (
      await api
        .post("/api/events/" + e.id + "/add-seats")
        .auth(a.token, { type: "bearer" })
        .send({ seats: 3 })
    ).body.seatsAvailable,
  ).toBe(8);
  for (const seats of [0, -1, 1.5, "2"])
    expect(
      (
        await api
          .post("/api/events/" + e.id + "/add-seats")
          .auth(a.token, { type: "bearer" })
          .send({ seats })
      ).status,
    ).toBe(400);
  await db.event.update({
    where: { id: e.id },
    data: { startsAt: new Date(0) },
  });
  expect(
    (
      await api
        .post("/api/events/" + e.id + "/add-seats")
        .auth(a.token, { type: "bearer" })
        .send({ seats: 1 })
    ).status,
  ).toBe(400);
  expect(
    (
      await api
        .post("/api/events/missing/add-seats")
        .auth(a.token, { type: "bearer" })
        .send({ seats: 1 })
    ).status,
  ).toBe(404);
});
it("prevents deleting an event with bookings", async () => {
  const a = await user("admin"),
    u = await user(),
    e = await event();
  await api
    .post("/api/events/" + e.id + "/book")
    .auth(u.token, { type: "bearer" })
    .send({ tickets: 1 });
  const r = await api
    .delete("/api/events/" + e.id)
    .auth(a.token, { type: "bearer" });
  expect(r.status).toBe(409);
  expect(await db.event.count()).toBe(1);
});
