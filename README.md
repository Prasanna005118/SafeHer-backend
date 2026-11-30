# SafeHer Backend

TypeScript, Express 5 and MongoDB backend for the SafeHer safety application.

## Requirements

- Node.js 20+
- MongoDB
- A 2Factor.in API key for SMS OTP delivery

## Setup

```bash
npm ci
cp .env.example .env
npm run build
npm test
npm start
```

Configure these environment variables:

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Long, random signing secret |
| `TWOFACTOR_API_KEY` | For OTP | 2Factor.in API key |
| `CORS_ORIGINS` | No | Comma-separated browser origins; defaults to localhost:3000 |
| `PORT` | No | HTTP port; defaults to 5000 |

Never commit `.env`. If a credential was ever committed, rotate it with its provider; deleting the file from the current branch does not erase it from Git history.

## API

All contact and emergency routes require `Authorization: Bearer <JWT>`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| POST | `/api/auth/send-otp` | Start OTP challenge; body: `{ "phoneNo": "9876543210" }` |
| POST | `/api/auth/verify-otp` | Verify challenge; body: `{ "phoneNo": "9876543210", "otp": "123456" }` |
| POST | `/api/contacts/add` | Add an emergency contact |
| GET | `/api/contacts/get` | List the authenticated user's contacts |
| PUT | `/api/contacts/update/:id` | Update an owned contact |
| DELETE | `/api/contacts/delete/:id` | Delete an owned contact |
| POST | `/api/emergency/sync` | Sync 1–100 validated offline alerts |

The OTP provider session identifier is stored server-side. Verification does not trust a session ID supplied by the client. Phone numbers are stored consistently as E.164 in the `phoneNo` field; ten-digit numbers are interpreted as Indian numbers.

## Security notes

- OTP challenges expire after five minutes and allow at most five verification attempts.
- OTP send requests are limited to three per phone/IP per 15-minute window; verification requests are limited to ten per IP per 15-minute window.
- The built-in limiter and OTP challenge store are in-memory and therefore process-local. Use a shared Redis store and durable challenge state before running multiple application instances.
- Contact updates/deletes always scope the query by both contact ID and authenticated user ID.
- Emergency sync validates coordinates, timestamps, statuses, contact identifiers and batch size.
- CORS is restricted to configured origins.
- Error responses avoid returning stack traces or provider payloads.

## Architecture

```mermaid
flowchart TD
  Client[Mobile / Web Client] --> API[Express API]
  API --> Auth[OTP + JWT Authentication]
  API --> Contacts[Contact Routes]
  API --> Alerts[Emergency Sync]
  Auth --> Provider[2Factor SMS Provider]
  Auth --> DB[(MongoDB)]
  Contacts --> DB
  Alerts --> DB
```

## Tests

`npm test` compiles TypeScript and runs the Node test suite. The suite covers phone normalization, OTP expiry/attempt limits, challenge clearing and owner-scoped contact query construction. Route-level integration tests against MongoDB and the live OTP provider still require a dedicated test environment.
