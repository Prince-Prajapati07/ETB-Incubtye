import { beforeEach, it, expect } from "vitest";
import { api, reset } from "./helpers.js";
beforeEach(reset);
const body = { name: "Ada", email: "ADA@example.com", password: "Strong@123" };
it("registers a user, ignores supplied admin role and hides hashes", async () => {
  const r = await api
    .post("/api/auth/register")
    .send({ ...body, role: "admin" });
  expect(r.status).toBe(201);
  expect(r.body.user).toMatchObject({
    name: "Ada",
    email: "ada@example.com",
    role: "user",
  });
  expect(r.body.user.passwordHash).toBeUndefined();
  expect(r.body.token).toBeTruthy();
});
it("rejects duplicate normalized emails", async () => {
  await api.post("/api/auth/register").send(body);
  expect((await api.post("/api/auth/register").send(body)).status).toBe(409);
});
it("validates registration", async () => {
  expect(
    (
      await api
        .post("/api/auth/register")
        .send({ name: "", email: "bad", password: "x" })
    ).status,
  ).toBe(400);
});
it("logs in without exposing hash", async () => {
  await api.post("/api/auth/register").send(body);
  const r = await api.post("/api/auth/login").send(body);
  expect(r.status).toBe(200);
  expect(r.body.token).toBeTruthy();
  expect(r.body.user.passwordHash).toBeUndefined();
});
it("returns identical generic errors for missing user and bad password", async () => {
  await api.post("/api/auth/register").send(body);
  const a = await api
    .post("/api/auth/login")
    .send({ ...body, password: "wrong" });
  const b = await api
    .post("/api/auth/login")
    .send({ ...body, email: "missing@example.com" });
  expect(a.status).toBe(401);
  expect(a.body).toEqual(b.body);
  expect(a.body.error.code).toBe("INVALID_CREDENTIALS");
});
it("rejects absent and invalid bearer tokens", async () => {
  expect((await api.get("/api/events")).status).toBe(401);
  expect(
    (await api.get("/api/events").set("Authorization", "Bearer broken")).status,
  ).toBe(401);
});
