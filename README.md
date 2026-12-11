# Event Ticket Booking System

A full-stack event ticket booking platform built as a TDD kata for the Incubyte assessment.
Users can register, log in, browse events and book tickets. Admins manage events and seats.

> **Status: work in progress.** The backend authentication module is complete and fully tested.
> Events, bookings and the React frontend are being built next (see [Roadmap](#roadmap)).

## Tech stack

| Layer | Choice |
|---|---|
| Runtime / language | Node.js, TypeScript |
| API framework | Express 5 |
| Database | MongoDB (Atlas or local) via Mongoose |
| Auth | JWT (HS256) with bcrypt password hashing, role-based access (`user` / `admin`) |
| Testing | Jest, ts-jest, Supertest, mongodb-memory-server |
| Frontend (planned) | React, Tailwind CSS, HTML5, CSS3 |

## What works today

- **Register** a user account (role is always `user`; it can never be set from the request)
- **Log in** as any user, or through a separate **admin login** that rejects non-admin accounts
- **JWT-protected routes** with `authenticate` and `requireRole(...)` middleware
  - `401` when the token is missing, malformed, expired or forged
  - `403` when the token is valid but the role is not allowed
- **Admin seeding** through a script, so admins are never created through the public API

## Project structure

```
.
├── backend/
│   ├── src/
│   │   ├── app.ts                 Express app factory
│   │   ├── server.ts              Entry point (connects DB, starts server)
│   │   ├── config.ts              Environment configuration
│   │   ├── db.ts                  MongoDB connection
│   │   ├── errors.ts              AppError (carries an HTTP status)
│   │   ├── types.ts
│   │   ├── models/                Mongoose schemas
│   │   ├── repositories/          All database access
│   │   ├── services/              Business rules
│   │   ├── validators/            Request validation
│   │   ├── middleware/            authenticate, requireRole, error handler
│   │   ├── routes/                HTTP routes
│   │   └── scripts/seedAdmin.ts   Creates the admin account
│   └── tests/                     Jest + Supertest test suites
├── frontend/                      React app (planned)
├── prompts/                       Raw AI chat history
└── README.md
```

### Design

Requests flow through clear layers, each with one job:

```
routes → services (rules) → validators → repositories (DB access) → models
```

- Routes only translate HTTP to service calls.
- Services hold the business rules, so they are easy to unit test.
- Repositories are the only place that touches Mongoose, so swapping the database only touches
  the repository and model layers. (The project started on SQLite and moved to MongoDB this way.)

## Getting started

### Prerequisites

- Node.js 20 or newer
- A MongoDB database for running the API: a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster or a local `mongod`
- **Not needed for tests.** The test suite starts its own temporary MongoDB.

### Backend setup

```bash
git clone https://github.com/Madhusudan0012/TDD_Kata_Incubyte_Assignment-.git
cd TDD_Kata_Incubyte_Assignment-/backend
npm install
```

Create `backend/.env` (copy `.env.example` and fill in real values):

| Variable | Description | Example |
|---|---|---|
| `PORT` | API port | `4000` |
| `JWT_SECRET` | Long random string used to sign tokens | *(generate your own)* |
| `JWT_EXPIRES_IN` | Token lifetime | `1h` |
| `MONGODB_URI` | MongoDB connection string, including the database name | `mongodb://127.0.0.1:27017/event_booking` |
| `ADMIN_NAME` | Seeded admin name | `Admin` |
| `ADMIN_EMAIL` | Seeded admin email | `admin@example.com` |
| `ADMIN_PASSWORD` | Seeded admin password | *(choose your own)* |

Generate a JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

Seed the admin and start the API:

```bash
npm run seed:admin
npm run dev
```

The API runs at `http://localhost:4000`.

### Frontend setup

Coming soon.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the API with auto-reload |
| `npm start` | Start the API |
| `npm test` | Run the test suite |
| `npm run test:coverage` | Run tests with a coverage report |
| `npm run typecheck` | Type-check without emitting files |
| `npm run seed:admin` | Create the admin account from `.env` |

## API reference

Base path: `/api/auth`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create a user account |
| POST | `/api/auth/login` | Public | Log in as a user or an admin, returns a JWT |
| POST | `/api/auth/admin/login` | Public | Log in as an admin only (`403` for non-admin accounts) |
| GET | `/api/auth/me` | Authenticated | Return the current user |

Protected routes expect the header `Authorization: Bearer <token>`.

### Examples

**Register**

```http
POST /api/auth/register
Content-Type: application/json

{ "name": "Asha Rao", "email": "asha@example.com", "password": "Password@123" }
```

```json
201 Created
{ "user": { "id": "665f...", "name": "Asha Rao", "email": "asha@example.com", "role": "user" } }
```

**Log in**

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "asha@example.com", "password": "Password@123" }
```

```json
200 OK
{ "token": "<jwt>", "user": { "id": "665f...", "name": "Asha Rao", "email": "asha@example.com", "role": "user" } }
```

### Error responses

| Status | When |
|---|---|
| `400` | Invalid or missing input, malformed JSON |
| `401` | Wrong credentials, or missing, invalid or expired token |
| `403` | Valid token but insufficient role, or a non-admin using the admin login |
| `404` | Token valid but the user no longer exists |
| `409` | Email is already registered |

Errors always have the shape `{ "error": "message" }`.

### Security decisions

- Passwords are hashed with bcrypt and never returned by the API.
- Login returns the same `401` message for an unknown email and a wrong password, so accounts cannot be discovered.
- The `role` field in a registration request is ignored, so users cannot make themselves admins.
- Emails are stored lowercase, and a unique database index guarantees no duplicates, even under simultaneous requests.
- JWT verification pins the `HS256` algorithm.
- Known trade-off: the role is stored in the token, so a role change takes effect when the token expires.

## Testing

This project is built test-first. Tests run against a throwaway in-memory MongoDB (only the
test suite uses it; the API itself connects to a real MongoDB). The database is wiped between tests.

```bash
cd backend
npm test
npm run test:coverage
```

### What the tests cover

- **Registration:** success response, no password leakage, password stored hashed, role escalation ignored, duplicate email (case-insensitive), simultaneous duplicate registrations, six invalid-input cases, malformed JSON
- **Login:** valid login, token contents (user id, role, expiry), identical `401` for wrong password and unknown email, missing credentials, admin login via the normal endpoint
- **Admin login:** admin succeeds, regular user gets `403`, wrong password gets `401`
- **`/me`:** valid token, missing token, garbage token, expired token, wrong-secret token, non-ObjectId subject, deleted user
- **Middleware:** `401` without a token, `403` for a user on an admin route, `200` for an admin

### Test report

```
Test Suites: 2 passed, 2 total
Tests:       30 passed, 30 total
Snapshots:   0 total
```

Coverage (paste the table from `npm run test:coverage` here):

```
<paste coverage output>
```

## Screenshots

Coming soon (the frontend is not built yet).

## Roadmap

- [x] Project setup (TypeScript, Jest, MongoDB)
- [x] Authentication with user and admin login
- [ ] Events: create, update, delete (admin), unique event code
- [ ] Event list (upcoming only) and search (name, venue, category, date range, price range)
- [ ] Booking: ticket count validation, no past events, price snapshot, seat decrement
- [ ] Cancellation (owner only, before start, seats restored) and add-seats (admin)
- [ ] React + Tailwind frontend
- [ ] Deployment (optional)

## My AI Usage

### Tools used

- **Claude (Anthropic)** in the claude.ai chat interface. All sessions are saved unedited in [`prompts/`](./prompts) (credentials redacted).

### How I used it

- Brainstormed the roadmap and the order of work for the two-day timeline.
- Discussed the auth design: JWT roles, `401` vs `403`, an admin-only login endpoint, and seeding admins through a script instead of the public API.
- Generated the first draft of the project scaffold, the test suites and the implementation for the auth module.
- Decided on MongoDB instead of the SQLite draft that was first suggested, because I already work with MongoDB, and had the code reworked for Mongoose.
- Debugged setup and tooling problems together with the assistant. The notable ones:
  - TypeScript 7 does not work with ts-jest, so I pinned TypeScript 6.
  - The MongoDB Node driver (7.6+) failed its connection handshake under Jest, so I applied the documented workaround in `db.ts`.
  - Leftover SQLite-era files caused errors after the database switch, so I replaced them with the MongoDB versions.
  - I pasted real credentials into a chat by mistake, so I rotated the Atlas password and JWT secret and redacted them from the saved history.
- Every commit that involved AI help carries a `Co-authored-by` trailer.

### Reflection

AI made the first draft of the backend much faster, especially the test cases and the security edge cases
(role escalation, enumeration-safe login errors, concurrent registrations). It also cost time:
generated code arrived in large batches, versions got mixed after I changed databases, and some fixes
depended on very recent library behaviour that I had to verify rather than trust. Debugging these
taught me more about how the toolchain fits together than the happy path would have.

What I would do differently: ask for one small step at a time, keep the red-green-refactor cycle
visible in the commit history, and read each file before committing it. I can explain every part of
the auth flow, from request to token to middleware, and I aim to hold the same standard for the
remaining modules.

## License

Created for an assessment. Not licensed for reuse.