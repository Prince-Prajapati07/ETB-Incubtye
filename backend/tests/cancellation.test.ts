import { beforeEach, it, expect } from "vitest";
import { api, reset, user, event } from "./helpers.js";
import { db } from "../src/db.js";
beforeEach(reset);
async function fixture() {
  const u = await user(),
    e = await event();
  const b = await api
    .post("/api/events/" + e.id + "/book")
    .auth(u.token, { type: "bearer" })
    .send({ tickets: 2 });
  return { u, e, id: b.body.id as string };
}
it("cancels for the owner and restores seats exactly once", async () => {
  const { u, e, id } = await fixture();
  const r = await api
    .post("/api/bookings/" + id + "/cancel")
    .auth(u.token, { type: "bearer" });
  expect(r.status).toBe(200);
  expect(r.body.status).toBe("cancelled");
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(5);
  expect(
    (
      await api
        .post("/api/bookings/" + id + "/cancel")
        .auth(u.token, { type: "bearer" })
    ).status,
  ).toBe(409);
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(5);
});
it("hides foreign and missing bookings with 404", async () => {
  const { id } = await fixture(),
    other = await user();
  for (const bookingId of [id, "missing"])
    expect(
      (
        await api
          .post("/api/bookings/" + bookingId + "/cancel")
          .auth(other.token, { type: "bearer" })
      ).status,
    ).toBe(404);
});
it("cannot cancel after the event starts", async () => {
  const { u, e, id } = await fixture();
  await db.event.update({
    where: { id: e.id },
    data: { startsAt: new Date(0) },
  });
  expect(
    (
      await api
        .post("/api/bookings/" + id + "/cancel")
        .auth(u.token, { type: "bearer" })
    ).status,
  ).toBe(400);
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(3);
  expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe(
    "confirmed",
  );
});
it("concurrent cancellation restores seats once and retains delete protection", async () => {
  const { u, e, id } = await fixture(),
    a = await user("admin");
  const results = await Promise.all(
    Array.from({ length: 3 }, () =>
      api
        .post("/api/bookings/" + id + "/cancel")
        .auth(u.token, { type: "bearer" }),
    ),
  );
  expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  expect(results.every((r) => [200, 409].includes(r.status))).toBe(true);
  expect(
    (await db.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable,
  ).toBe(5);
  expect(
    (await api.delete("/api/events/" + e.id).auth(a.token, { type: "bearer" }))
      .status,
  ).toBe(409);
});
