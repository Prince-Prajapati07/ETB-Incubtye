import { beforeEach, it, expect } from "vitest";
import { api, reset, user, event, eventData } from "./helpers.js";
beforeEach(reset);
it("protects all event and booking routes without JWT", async () => {
  for (const [method, path] of [
    ["get", "/events"],
    ["get", "/events/search"],
    ["post", "/events"],
    ["put", "/events/x"],
    ["delete", "/events/x"],
    ["post", "/events/x/book"],
    ["post", "/events/x/add-seats"],
    ["get", "/bookings/me"],
    ["post", "/bookings/x/cancel"],
  ] as const) {
    expect((await api[method]("/api" + path)).status).toBe(401);
  }
});
it("denies nonadmins all administrative operations", async () => {
  const u = await user();
  for (const [method, path] of [
    ["post", "/events"],
    ["put", "/events/x"],
    ["delete", "/events/x"],
    ["post", "/events/x/add-seats"],
  ] as const)
    expect(
      (await api[method]("/api" + path).auth(u.token, { type: "bearer" }))
        .status,
    ).toBe(403);
});
it("creates normalized codes and rejects duplicate create/update", async () => {
  const a = await user("admin");
  const r = await api
    .post("/api/events")
    .auth(a.token, { type: "bearer" })
    .send(eventData());
  expect(r.status).toBe(201);
  expect(r.body.code).toBe("LIVE");
  expect(
    (
      await api
        .post("/api/events")
        .auth(a.token, { type: "bearer" })
        .send(eventData({ code: "live" }))
    ).status,
  ).toBe(409);
  const e = await event({ code: "OTHER" });
  expect(
    (
      await api
        .put("/api/events/" + e.id)
        .auth(a.token, { type: "bearer" })
        .send({ code: " live " })
    ).status,
  ).toBe(409);
});
it("enforces unique event code in database", async () => {
  await event();
  await expect(event()).rejects.toThrow();
});
it("rejects past dates and invalid event fields on create/update", async () => {
  const a = await user("admin");
  const e = await event();
  for (const changes of [
    { startsAt: new Date(0).toISOString() },
    { ticketPrice: -1 },
    { seatsAvailable: 1.5 },
    { category: "unknown" },
    { code: " " },
  ]) {
    expect(
      (
        await api
          .post("/api/events")
          .auth(a.token, { type: "bearer" })
          .send(eventData(changes))
      ).status,
    ).toBe(400);
    expect(
      (
        await api
          .put("/api/events/" + e.id)
          .auth(a.token, { type: "bearer" })
          .send(changes)
      ).status,
    ).toBe(400);
  }
});
it("lists upcoming events ordered by date", async () => {
  const u = await user();
  await event({ code: "LATER", startsAt: new Date(Date.now() + 172800000) });
  await event();
  await event({ code: "PAST", startsAt: new Date(0) });
  const r = await api.get("/api/events").auth(u.token, { type: "bearer" });
  expect(r.status).toBe(200);
  expect(r.body.map((e: { code: string }) => e.code)).toEqual([
    "LIVE",
    "LATER",
  ]);
});
it("combines all search filters and excludes past events", async () => {
  const u = await user();
  await event();
  await event({ code: "OTHER", venue: "Elsewhere" });
  await event({ code: "PAST", startsAt: new Date(0) });
  const r = await api
    .get("/api/events/search")
    .auth(u.token, { type: "bearer" })
    .query({
      name: "music",
      venue: "hall",
      category: "concert",
      dateFrom: new Date().toISOString(),
      dateTo: new Date(Date.now() + 172800000).toISOString(),
      minPrice: 400,
      maxPrice: 600,
    });
  expect(r.status).toBe(200);
  expect(r.body).toHaveLength(1);
});
it("rejects invalid and reversed search parameters", async () => {
  const u = await user();
  for (const q of [
    { category: "bad" },
    { dateFrom: "bad" },
    { minPrice: "abc" },
    { minPrice: -1 },
    { minPrice: 5, maxPrice: 2 },
    { dateFrom: "2030-01-02", dateTo: "2030-01-01" },
    { maxPrice: 1.5 },
    { surprise: "x" },
  ])
    expect(
      (
        await api
          .get("/api/events/search")
          .auth(u.token, { type: "bearer" })
          .query(q)
      ).status,
    ).toBe(400);
});
it("updates and deletes an event, returning 404 for missing resources", async () => {
  const a = await user("admin");
  const e = await event();
  expect(
    (
      await api
        .put("/api/events/" + e.id)
        .auth(a.token, { type: "bearer" })
        .send({ name: "Updated" })
    ).body.name,
  ).toBe("Updated");
  expect(
    (await api.delete("/api/events/" + e.id).auth(a.token, { type: "bearer" }))
      .status,
  ).toBe(200);
  expect(
    (await api.delete("/api/events/" + e.id).auth(a.token, { type: "bearer" }))
      .status,
  ).toBe(404);
  expect(
    (
      await api
        .put("/api/events/missing")
        .auth(a.token, { type: "bearer" })
        .send({ name: "X" })
    ).status,
  ).toBe(404);
});
