import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db.js";

export const app = express();
const api = express.Router();
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "32kb" }));
app.use("/api", api);

class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
function fail(status: number, code: string, message: string): never {
  throw new ApiError(status, code, message);
}
const safeUser = { id: true, name: true, email: true, role: true } as const;
function secret() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
  return process.env.JWT_SECRET;
}
const auth: RequestHandler = async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) {
    next(new ApiError(401, "UNAUTHORIZED", "Please log in"));
    return;
  }
  try {
    const payload = jwt.verify(token, secret(), { algorithms: ["HS256"] });
    if (typeof payload === "string" || !payload.sub) throw new Error();
    const user = await db.user.findUnique({
      where: { id: String(payload.sub) },
      select: safeUser,
    });
    if (!user) throw new Error();
    res.locals.user = user;
    next();
  } catch {
    next(new ApiError(401, "UNAUTHORIZED", "Invalid or expired session"));
  }
};
const admin: RequestHandler = (_req, res, next) => {
  res.locals.user.role === "admin"
    ? next()
    : next(new ApiError(403, "FORBIDDEN", "Administrator access required"));
};
api.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
const email = z.string().trim().toLowerCase().pipe(z.email());
const registration = z.object({
  name: z.string().trim().min(1).max(100),
  email,
  password: z
    .string()
    .min(8)
    .max(72)
    .refine(
      (s) => Buffer.byteLength(s, "utf8") <= 72,
      "Password must be at most 72 UTF-8 bytes",
    ),
});
const login = z.object({ email, password: z.string().min(1).max(72) });
api.post("/auth/register", async (req, res) => {
  const input = registration.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await db.user.create({
    data: { name: input.name, email: input.email, passwordHash, role: "user" },
    select: safeUser,
  });
  res.status(201).json({
    user,
    token: jwt.sign({ sub: user.id }, secret(), { expiresIn: "8h" }),
  });
});
api.post("/auth/login", async (req, res) => {
  const input = login.parse(req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  // A fixed valid hash keeps nonexistent-user attempts on the bcrypt path too.
  const valid = await bcrypt.compare(
    input.password,
    user?.passwordHash ||
      "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
  );
  if (!user || !valid)
    fail(401, "INVALID_CREDENTIALS", "Invalid email or password");
  res.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    token: jwt.sign({ sub: user.id }, secret(), { expiresIn: "8h" }),
  });
});
api.use(auth);
app.use((_req, _res, next) =>
  next(new ApiError(404, "NOT_FOUND", "Resource not found")),
);
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: err.issues
          .map((i) => i.path.join(".") + ": " + i.message)
          .join("; "),
      },
    });
    return;
  }
  if (err instanceof ApiError) {
    res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        error: {
          code: "DUPLICATE",
          message: "Email or event code already exists",
        },
      });
      return;
    }
    if (err.code === "P2025") {
      res
        .status(404)
        .json({ error: { code: "NOT_FOUND", message: "Resource not found" } });
      return;
    }
    if (["P2003", "P2034", "P2028", "P1008"].includes(err.code)) {
      res.status(409).json({
        error: {
          code: "CONFLICT",
          message: "Resource changed or is in use; please retry",
        },
      });
      return;
    }
  }
  if (err instanceof SyntaxError && "body" in err) {
    res
      .status(400)
      .json({ error: { code: "INVALID_JSON", message: "Invalid JSON body" } });
    return;
  }
  console.error(err);
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Unexpected server error" },
  });
};
app.use(errors);

const integer = z.number().int().min(0).max(2147483647);
const future = z.iso
  .datetime({ offset: true })
  .transform((s) => new Date(s))
  .refine((d) => d.getTime() > Date.now(), "Event must start in the future");
const category = z.enum(["concert", "conference", "sports", "theatre"]);
const eventFields = z
  .object({
    code: z.string().trim().toUpperCase().min(1).max(30),
    name: z.string().trim().min(1).max(150),
    venue: z.string().trim().min(1).max(200),
    category,
    startsAt: future,
    ticketPrice: integer,
    seatsAvailable: integer,
  })
  .strict();
api.post("/events", admin, async (req, res) => {
  const data = eventFields.parse(req.body);
  res.status(201).json(await db.event.create({ data }));
});
const searchDate = z
  .string()
  .refine(
    (s) =>
      z.iso.date().safeParse(s).success ||
      z.iso.datetime({ offset: true }).safeParse(s).success,
    "Use YYYY-MM-DD or an ISO timestamp",
  )
  .refine((s) => Number.isFinite(Date.parse(s)), "Invalid date")
  .transform((s) => new Date(s));
const priceQuery = z.string().regex(/^\d+$/).transform(Number).pipe(integer);
const filters = z
  .object({
    name: z.string().trim().max(150).optional(),
    venue: z.string().trim().max(200).optional(),
    category: category.optional(),
    dateFrom: searchDate.optional(),
    dateTo: searchDate.optional(),
    minPrice: priceQuery.optional(),
    maxPrice: priceQuery.optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.minPrice === undefined ||
      v.maxPrice === undefined ||
      v.minPrice <= v.maxPrice,
    "minPrice must not exceed maxPrice",
  )
  .refine(
    (v) => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo,
    "dateFrom must not exceed dateTo",
  );
api.get("/events/search", async (req, res) => {
  const f = filters.parse(req.query);
  res.json(
    await db.event.findMany({
      where: {
        startsAt: { gt: new Date(), gte: f.dateFrom, lte: f.dateTo },
        ...(f.name ? { name: { contains: f.name } } : {}),
        ...(f.venue ? { venue: { contains: f.venue } } : {}),
        category: f.category,
        ticketPrice: { gte: f.minPrice, lte: f.maxPrice },
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    }),
  );
});
api.get("/events", async (_req, res) => {
  res.json(
    await db.event.findMany({
      where: { startsAt: { gt: new Date() } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    }),
  );
});
api.put("/events/:id", admin, async (req, res) => {
  const data = eventFields
    .partial()
    .refine((v) => Object.keys(v).length > 0, "Provide at least one field")
    .parse(req.body);
  res.json(
    await db.event.update({ where: { id: String(req.params.id) }, data }),
  );
});
api.delete("/events/:id", admin, async (req, res) => {
  await db.$transaction(async (tx) => {
    const e = await tx.event.findUnique({
      where: { id: String(req.params.id) },
      include: { _count: { select: { bookings: true } } },
    });
    if (!e) fail(404, "NOT_FOUND", "Event not found");
    if (e._count.bookings)
      fail(409, "HAS_BOOKINGS", "Events with bookings cannot be deleted");
    await tx.event.delete({ where: { id: e.id } });
  });
  res.json({ message: "Event deleted" });
});
api.use("/events/:id/add-seats", admin);

const quantity = z.number().int().min(1).max(2147483647);
api.post("/events/:id/book", async (req, res) => {
  const { tickets } = z.object({ tickets: quantity }).strict().parse(req.body);
  const eventId = String(req.params.id);
  const booking = await db.$transaction(
    async (tx) => {
      // Write first: SQLite serializes writers. The predicate is evaluated while holding
      // the write lock, so two requests cannot both consume the last seat.
      const changed = await tx.event.updateMany({
        where: {
          id: eventId,
          startsAt: { gt: new Date() },
          seatsAvailable: { gte: tickets },
        },
        data: { seatsAvailable: { decrement: tickets } },
      });
      if (!changed.count) {
        const e = await tx.event.findUnique({ where: { id: eventId } });
        if (!e) fail(404, "NOT_FOUND", "Event not found");
        if (e.startsAt <= new Date())
          fail(400, "EVENT_STARTED", "This event has already started");
        fail(400, "INSUFFICIENT_SEATS", "Not enough seats available");
      }
      const e = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
      const totalPrice = e.ticketPrice * tickets;
      if (totalPrice > 2147483647)
        fail(400, "PRICE_LIMIT", "Booking total exceeds the supported limit");
      return tx.booking.create({
        data: { userId: res.locals.user.id, eventId, tickets, totalPrice },
      });
    },
    { maxWait: 10000, timeout: 10000 },
  );
  res.status(201).json(booking);
});
api.get("/bookings/me", async (_req, res) => {
  res.json(
    await db.booking.findMany({
      where: { userId: res.locals.user.id },
      include: { event: true },
      orderBy: [{ bookedAt: "desc" }, { id: "asc" }],
    }),
  );
});
api.post("/events/:id/add-seats", admin, async (req, res) => {
  const { seats } = z.object({ seats: quantity }).strict().parse(req.body);
  const e = await db.$transaction(async (tx) => {
    const changed = await tx.event.updateMany({
      where: {
        id: String(req.params.id),
        startsAt: { gt: new Date() },
        seatsAvailable: { lte: 2147483647 - seats },
      },
      data: { seatsAvailable: { increment: seats } },
    });
    if (!changed.count) {
      const existing = await tx.event.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!existing) fail(404, "NOT_FOUND", "Event not found");
      fail(
        400,
        "INVALID_SEATS",
        "Event has started or the seat limit would be exceeded",
      );
    }
    return tx.event.findUniqueOrThrow({ where: { id: String(req.params.id) } });
  });
  res.json(e);
});

api.post("/bookings/:id/cancel", async (req, res) => {
  const id = String(req.params.id),
    userId = res.locals.user.id as string;
  const booking = await db.$transaction(
    async (tx) => {
      // The status transition and refund share the same transaction. A concurrent
      // request cannot refund the same booking after this conditional write.
      const changed = await tx.booking.updateMany({
        where: {
          id,
          userId,
          status: "confirmed",
          event: { startsAt: { gt: new Date() } },
        },
        data: { status: "cancelled" },
      });
      if (!changed.count) {
        const existing = await tx.booking.findFirst({
          where: { id, userId },
          include: { event: true },
        });
        if (!existing) fail(404, "NOT_FOUND", "Booking not found");
        if (existing.status === "cancelled")
          fail(409, "ALREADY_CANCELLED", "Booking is already cancelled");
        fail(400, "EVENT_STARTED", "Cannot cancel after the event starts");
      }
      const b = await tx.booking.findUniqueOrThrow({ where: { id } });
      const restored = await tx.event.updateMany({
        where: {
          id: b.eventId,
          seatsAvailable: { lte: 2147483647 - b.tickets },
        },
        data: { seatsAvailable: { increment: b.tickets } },
      });
      if (!restored.count)
        fail(
          409,
          "SEAT_LIMIT",
          "Cancellation would exceed the seat limit; contact the administrator",
        );
      return b;
    },
    { maxWait: 10000, timeout: 10000 },
  );
  res.json(booking);
});
