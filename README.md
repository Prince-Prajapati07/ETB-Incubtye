# Gather · Event Ticket Booking

A full-stack Event Ticket Booking kata for the Incubyte assessment. Discover upcoming experiences, combine filters, book tickets and cancel your own bookings. Administrators manage events and inventory. SQLite persists data between runs.

## Stack and reasons

| Layer          | Choice                                            | Reason                                                            |
| -------------- | ------------------------------------------------- | ----------------------------------------------------------------- |
| API            | Node 22, TypeScript, Express 5                    | Typed HTTP handlers; async errors reach one error handler         |
| Persistence    | Prisma 6, SQLite file                             | Versioned schema/migrations without a database server             |
| Validation     | Zod                                               | Explicit request boundaries and readable errors                   |
| Authentication | bcrypt, JWT bearer                                | Hashed passwords, expiring sessions, database-authoritative roles |
| UI             | React, Vite, TypeScript, Tailwind 4, React Router | Responsive pages and reusable controls; plain fetch               |
| Tests          | Vitest, Supertest, V8 coverage                    | Real HTTP handlers and isolated SQLite integration tests          |

## Folder structure

```text
backend/
  prisma/              schema, SQL migration, idempotent demo seed
  scripts/migrate.mjs   initializes SQLite file and applies migrations
  src/app.ts           validation, auth, routes, error handling
  src/db.ts            Prisma client
  src/server.ts        environment, listener, graceful shutdown
  tests/               HTTP integration tests and fixtures
frontend/
  src/                 auth, discovery, bookings, admin, shared UI
  vite.config.ts       React/Tailwind plugins and /api development proxy
prompts/               original saved Codex JSONL, exporter, provenance
```

## Exact setup and run steps

Prerequisites: Node.js **22.12+** (or a compatible newer LTS), npm 10+, Git. No external database service.

From this repository root:

```sh
npm ci
cp backend/.env.example backend/.env
# Replace JWT_SECRET in backend/.env with a random secret (32+ characters).
# Generate a value with:
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run db:migrate
npm run db:seed
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). API: [http://localhost:3001/api](http://localhost:3001/api). Ctrl+C stops both development processes. Reuse an existing instance instead of starting another.

**This local working copy is already migrated and seeded.** Its ignored backend/.env has a generated secret, so start it with **npm run dev**. These private/generated files are excluded from Git.

DATABASE_URL=file:./dev.db resolves to backend/prisma/dev.db. The database persists between runs. Reseeding preserves accounts, inventory, event dates and bookings. On a fresh database, six events start 3–30 days after seed time, covering all four categories with one sold-out event. Existing dates do not move when reseeding.

| Backend .env variable | Meaning                                          |
| --------------------- | ------------------------------------------------ |
| DATABASE_URL          | SQLite file URL                                  |
| JWT_SECRET            | Required; server enforces at least 32 characters |
| PORT                  | API port, default 3001                           |
| CORS_ORIGIN           | Frontend origin, default http://localhost:5173   |

The frontend uses /api through Vite's development proxy. Optional frontend/.env can set VITE_API_URL. If changing the backend port, update frontend/vite.config.ts. Vite uses port 5173 strictly so it cannot silently switch to a different CORS origin.

### Demo accounts

| Role  | Email            | Password  |
| ----- | ---------------- | --------- |
| Admin | admin@demo.local | Admin@123 |
| User  | user@demo.local  | User@123  |

Registration always creates a regular user; only the seed creates the demo administrator.

## API reference

All event/booking routes require **Authorization: Bearer TOKEN**. Auth and health are public. IDs are opaque strings.

| Method | Path                      | Access    | Body / query             | Success                          |
| ------ | ------------------------- | --------- | ------------------------ | -------------------------------- |
| GET    | /api/health               | Public    | —                        | 200                              |
| POST   | /api/auth/register        | Public    | name, email, password    | 201; user + token                |
| POST   | /api/auth/login           | Public    | email, password          | 200; user + token                |
| GET    | /api/events               | Signed in | —                        | 200; upcoming, date-sorted array |
| GET    | /api/events/search        | Signed in | filters below            | 200; event array                 |
| POST   | /api/events               | Admin     | all event fields         | 201; event                       |
| PUT    | /api/events/:id           | Admin     | at least one event field | 200; event                       |
| DELETE | /api/events/:id           | Admin     | —                        | 200; message                     |
| POST   | /api/events/:id/book      | Signed in | {"tickets":2}            | 201; booking                     |
| POST   | /api/events/:id/add-seats | Admin     | {"seats":10}             | 200; event                       |
| GET    | /api/bookings/me          | Signed in | —                        | 200; own bookings with event     |
| POST   | /api/bookings/:id/cancel  | Owner     | —                        | 200; cancelled booking           |

Event fields: **code, name, venue, category, startsAt, ticketPrice, seatsAvailable**. Categories: concert, conference, sports, theatre. Prices are integer **rupees**, not paise; zero is valid. Datetimes are ISO 8601 with offsets. Admin input uses the browser's local timezone.

Search parameters combine: **name, venue, category, dateFrom, dateTo, minPrice, maxPrice**. SQLite matches name/venue substrings without ASCII case sensitivity. Dates accept valid YYYY-MM-DD or ISO timestamps with offsets. Bounds are inclusive, but results must be strictly in the future. An API date-only upper bound is midnight UTC; the UI sends end-of-day UTC for its Until field. Price bounds must be nonnegative whole numbers. Reversed ranges, unknown parameters and invalid values return 400.

Errors consistently use:

```json
{
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Not enough seats available"
  }
}
```

400: invalid input/business rule; 401: absent/invalid/expired JWT or generic bad login; 403: non-admin on admin routes; 404: missing resource or foreign booking; 409: duplicate email/code, double cancellation, event with bookings, or transaction contention.

## Business rules and atomicity

- Codes are trimmed/uppercased on create and update. A database unique constraint also protects against races.
- Registration normalizes emails, hashes passwords and ignores supplied roles. Hashes never appear in API responses. JWTs expire in eight hours; each authenticated request reads the current user/role from the database.
- Tickets must be positive whole numbers within available inventory. Failed requests leave seats unchanged.
- Create/update dates must be future dates. Started events cannot be booked or have seats added.
- Booking begins with a **conditional seat decrement in a transaction**, then reads the price and creates the booking. SQLite serializes writers, so the seat predicate is evaluated under the write lock. Any failure rolls back the decrement. The concurrency test sends four requests for one seat.
- The total records the price at booking time. Future price edits do not change booked totals.
- Cancellation conditionally changes an owned, confirmed, future-event booking to cancelled and restores seats in the same transaction. A repeated/concurrent request cannot refund twice. Foreign bookings return 404.
- All booking history, including cancelled bookings, prevents event deletion. A foreign key adds database protection.
- Seat additions are positive integers. Numeric inputs and computed totals fit Prisma's signed 32-bit storage range. Cancellation rolls back if an admin inventory edit would make seat restoration overflow.
- Admin edit sets available inventory explicitly. Add seats performs an atomic increment and is preferable for adding live inventory.

## Tests and validation

```sh
npm test                            # full backend suite
npm test -- auth.test.ts            # one slice
npm test -- --coverage              # full suite and V8 coverage
npm run typecheck                   # API, tests, seed, frontend
npm run build                       # API compilation, then Vite build
```

Tests apply committed migrations to ignored backend/prisma/test.db, clean fixtures between tests, run files sequentially and disconnect Prisma afterward. They never touch the development database. Do not run two test processes simultaneously against this test database.

### Final test report

Final run: **28 tests passed in 6 files**, zero failures.

| Metric     | Actual result                                   |
| ---------- | ----------------------------------------------- |
| Statements | 93.54% (348 / 372)                              |
| Lines      | 93.54% (348 / 372)                              |
| Branches   | 90.38% (94 / 104)                               |
| Functions  | 100% (9 / 9)                                    |
| Typecheck  | Passed, backend including tests/seed + frontend |
| Build      | Passed, TypeScript API + Vite frontend          |

The full coverage run, typecheck and build were each executed once at completion. Earlier runs targeted only the backend slice under development. Initial infrastructure failures and the missing add-seats guard were fixed before their slices were committed green.

Coverage includes production API code and the database client; the standalone listener is excluded. The original implementation pass excluded frontend tests, browser verification, screenshots, smoke testing and deployment. A later authorized documentation pass captured the four real application screens below and created a two-ticket booking through the UI; it did not rerun the test suite.

### TDD history

Backend slices have paired commits: failing tests, then implementation after the same file passes. Slices cover health, auth, events/search/admin guards, booking/concurrency, cancellation and idempotent seed. Frontend and documentation use feature/documentation commits because frontend tests were explicitly excluded; no red/green result is claimed for them.

## My AI Usage

I used Muse to plan the assessment prompt and organize the requirements before giving them to Codex. Both original sessions are included in prompts/: claude-muse-session.md is the Muse planning session exactly as provided, unedited, and codex-session.jsonl is the saved Codex session with privacy-only redactions.

I used Codex to implement the API, frontend, schema, migration, seed, tests and README. Codex wrote failing backend tests, ran the relevant file, committed the red state, implemented that slice, and ran the same file before committing the green state. I initially requested a local-only workflow without frontend tests, browser verification, screenshots, smoke tests, deployment or pushing. I later authorized four real application screenshots, a session export refresh and a normal push to main, without rerunning the tests or changing application code.

Codex also debugged the implementation. Initially the Prisma test setup failed before application assertions because the SQLite file needed to exist and an already-pushed test schema could not be treated as a fresh migration database. Codex repaired that setup before confirming the health test failed for the expected missing behavior. The events test also caught a missing add-seats admin guard, which Codex added before finishing the slice.

AI helped with the mechanical work of wiring routes, forms and fixtures. I still need to understand and defend the important boundaries: why registration cannot grant admin access, why foreign bookings return 404, why booking starts with a conditional write, and why cancellation must change status and restore inventory in one transaction.

I do not treat generated code or a green suite as proof of a finished product. The API has automated tests and the frontend is compiled, and a later documentation pass captured the real login, events, confirmed booking and admin screens. I still need to review the code myself; screenshots do not replace a full manual review. JWTs in localStorage were an explicit kata requirement; I would revisit session storage and broader security controls before a public launch. SQLite keeps this assessment easy to review, while a larger deployment would need a fresh database and operational review.

The original saved Codex session is in prompts/codex-session.jsonl with privacy-only redactions. A snapshot exported during a chat cannot contain its not-yet-written final reply. The included exporter can refresh it after the chat finishes; prompts/README.md explains that boundary.

## Screenshots

### Login

The sign-in page with an empty form.

![Login page](docs/screenshots/login.png)

### Events

User dashboard with event cards and combinable filters.

![Events dashboard](docs/screenshots/events.png)

### My Bookings

A confirmed booking for two tickets, created through the running UI.

![My Bookings with confirmed tickets](docs/screenshots/my-bookings.png)

### Admin

Event creation and management, including edit, delete and add-seats controls.

![Admin event management](docs/screenshots/admin.png)

Captured from the locally running app with headless Chromium at a 1440 × 1080 desktop viewport; longer pages use full-page captures.

## Scope

Assessment repository; no deployment was performed. Payments, email tickets, password recovery and token revocation are outside this kata. Hosting would need SPA fallback and /api routing; hosting setup is outside this task.
