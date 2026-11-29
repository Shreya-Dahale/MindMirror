# MindMirror

An NLP-assisted journaling platform for emotional self-awareness, for adults (18+), in English.
It does not diagnose or treat anything and is not an emergency service.

**Team:** Shreya J, Shreya D, Divyanka

## Status

| Part | Owner | Status |
|---|---|---|
| Backend routing, validation, authentication, database models | Shreya J | **Done** |
| Journal create, list, view, edit, delete; profile and account deletion | Shreya J | **Done** |
| Quiz, insights and calendar **routes** | Shreya J | **Done** (they call the services below) |
| WHO-5 scoring, indices, suggestions, calendar data, ML client, pipeline | Shreya D | Commented placeholders |
| Crisis-language check | Shreya D | **Not built** |
| ML service and training | Shreya D | Commented placeholders |
| Data preparation and labelling | Shreya J | Commented placeholders |
| Frontend | Divyanka | Not part of this package |

Until the services are written, quiz submission, insights and calendar return `501 NOT_IMPLEMENTED`.
Journals are saved with `analysisStatus: "pending"` and `safety.status: "not_checked"`.

> **Do not let real users write journals yet.** There is no crisis-language check.
> Use fictional test entries only.

## Folder structure

```
mindmirror/
  server/
    src/
      config/       settings, database, Firebase Admin
      middleware/   authentication, validation, input rules, limits, errors
      routes/       URL to controller mapping
      controllers/  request handling
      models/       MongoDB schemas
      services/     account deletion (done); other files are placeholders
      utils/        errors and dates
      app.js        builds the Express app
      index.js      starts the server
    tests/          API and security tests
    scripts/        get-token.js
    .env.example
  ml-service/       Python placeholders
  data/             data notes and placeholders
  docs/             API contract and Postman collection
```

## Setup

You need Node.js 22 or newer, a MongoDB database and a Firebase project.

1. **Install**
   ```bash
   cd server
   npm ci
   cp .env.example .env        # Windows: copy .env.example .env
   ```
2. **MongoDB:** create an Atlas cluster, a database user with read/write access to the
   `mindmirror` database only, and allow your IP address. Put the connection string in `MONGODB_URI`.
3. **Firebase:** create a project. Under Authentication > Sign-in method, enable only
   **Email/Password** and **Google**.
4. **Service account:** Project settings > Service accounts > Generate new private key.
   Copy `project_id`, `client_email` and `private_key` into `.env`. Delete the JSON file
   or keep it outside the project. **Never commit or share it.**
5. **Run**
   ```bash
   npm run dev
   ```
   Check http://localhost:5000/api/health, which returns `{"status":"ok"}`.

## Try it without a frontend

Put your Firebase **Web API key** in `.env`. Then, with a test account (macOS, Linux or Git Bash):

```bash
TEST_EMAIL=you@example.com TEST_PASSWORD='a-test-password' npm run token -- signup
# click the link in the verification email
TEST_EMAIL=you@example.com TEST_PASSWORD='a-test-password' npm run token
```

In PowerShell, set `$env:TEST_EMAIL` and `$env:TEST_PASSWORD` first, then run `npm run token`.

Import `docs/MindMirror.postman_collection.json` into Postman, paste the token into the
`token` collection variable, run **Create profile**, then **Create journal**.
All routes and errors are in [`docs/api-contract.md`](docs/api-contract.md).

## Tests

```bash
cd server
npm test
```

The first run downloads a temporary MongoDB, so it needs internet access and can be slow.
If it times out, run it again, or set `MONGODB_URI_TEST` to an **empty test database**
whose name contains `test`. **The tests erase that database.**

Firebase is replaced by a fake in tests. Also check sign-up, email verification, token use and
account deletion once with your real Firebase test project.

## How login works

1. The frontend signs the user in with the Firebase SDK and gets an ID token.
2. It sends `Authorization: Bearer <token>` with every request.
3. The server verifies the token, including whether it was revoked or the account disabled.
4. The user's identity comes only from that token. Every data query filters by that user.

Password reset, sending the verification email and logout are done by the Firebase SDK
in the frontend. We never store passwords. For account deletion, the frontend must ask the
user to sign in again, then send a fresh token.

## Security

### What the server does
- Requires a valid token on every route except the health check.
- Accepts only Google and email/password sign-in; email accounts must be verified.
- Gives the same `404` for another user's journal and a missing one.
- Validates the body, query and ID on every data route, and rejects unknown fields.
- Limits requests per IP address, and data changes per account.
- Limits body size (100 KB), text length and insight date range.
- Uses security headers, a CORS allow-list and `Cache-Control: no-store`.
- Does not log request bodies. Unexpected errors are logged without their message.
- Requires a recent sign-in to delete an account; deletes linked records and the Firebase login.
- Discards analysis results if a journal is edited or deleted while being processed.
- With `NODE_ENV=production`, refuses to start with email verification off, non-HTTPS
  CORS origins or the Firebase emulator setting.

### What it does NOT cover
No software is guaranteed to be free of loopholes. This code has automated tests,
but no independent security audit or penetration test.

- **Journal text is not end-to-end encrypted.** Anyone with database access can read it.
  Restrict that access. Consider field-level encryption.
- **HTTPS** must be provided by your host. Atlas settings, IP access and backups are yours to configure.
  Deleted data may remain in backups for as long as they are kept.
- **Rate limits** are kept in memory. They reset on restart and are not shared between servers.
  They do not stop distributed attacks. People on the same network share the IP limit.
- Behind a proxy (such as Render), set `TRUST_PROXY` correctly, or IP limits will be wrong.
  Check this on the deployed server. Never trust more proxies than you have.
- Account deletion is not a database transaction. A request that was already running
  could leave a record behind in rare timing cases. If deletion fails, it can be retried.
- Two edits to one journal at the same time: the last one saved wins.
- CORS is a browser rule, not access control. Token checks protect the data.
- `npm audit` can report issues in development tools. Check runtime packages with
  `npm audit --omit=dev`, and run it again before deploying.

### Before deploying
- [ ] `.env` and service account keys are not in Git (a leaked key must be revoked)
- [ ] `NODE_ENV=production`, HTTPS, and the real frontend URL in `CORS_ORIGINS`
- [ ] Only Google and Email/Password enabled in Firebase
- [ ] Database user has the least access needed
- [ ] ML service is private and needs `ML_SERVICE_KEY`
- [ ] Crisis-language check built, tested and reviewed
- [ ] Consent and privacy text shown to users

## Notes for teammates

**Shreya D:** start with `services/scoring.js`, `safety.js`, then `mlClient.js`,
`analysisPipeline.js`, `indices.js`, `suggestions.js` and `calendar.js`. Each file explains
its inputs and outputs. Always filter database queries by user id. When you finish a
service, update the tests that expect `501` or `not_checked`.

`recomputeDay` can be called by several requests at once, so make it safe to repeat (use upserts).

**Divyanka:** follow `docs/api-contract.md`. Tell us your frontend URL for `CORS_ORIGINS`.
Never put the service account key or any server secret in frontend code.

## WHO-5 attribution

World Health Organization. The World Health Organization-Five Well-Being Index (WHO-5).
Geneva: World Health Organization; 2024. License: CC-BY-NC-SA 3.0 IGO.
Use is non-commercial. WHO does not endorse this project.
