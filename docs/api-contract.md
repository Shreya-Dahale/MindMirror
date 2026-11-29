# API contract

Base URL: `http://localhost:5000/api`

Every route except `GET /health` needs `Authorization: Bearer <Firebase ID token>`.
Request bodies must be `application/json` (maximum 100 KB). Unknown fields and query
parameters are rejected. Dates are the user's local date, `YYYY-MM-DD`.

## Routes

| Method and path | Body or query | Success | Needs |
|---|---|---|---|
| GET /health | none | 200 | nothing |
| POST /users/me | `isAdultConfirmed`, `analysisConsent` (booleans, required); `displayName`, `timezone` (optional) | 201 | token |
| GET /users/me | none | 200 | profile |
| PATCH /users/me | at least one of the four fields above | 200 | profile |
| DELETE /users/me | none | 204 | sign-in within 5 minutes |
| POST /journals | `dayText` (required), `upsetText`, `excitingText`, `localDate` | 201 | 18+, consent |
| GET /journals | `date`, or `from`/`to`; `page`, `limit` (max 100) | 200 | profile |
| GET /journals/:id | none | 200 | owner |
| PUT /journals/:id | all three answers (a missing optional answer is cleared) | 200 | owner, 18+, consent |
| POST /journals/:id/analyze | none | 200 | owner, 18+, consent |
| DELETE /journals/:id | none | 204 | owner |
| POST /quizzes | `answers`: five whole numbers 0 to 5 | 201 (501 until scoring exists) | 18+ |
| GET /quizzes | `page`, `limit` | 200 | profile |
| GET /insights | `from`, `to` (required, up to 366 days) | 501 until built | profile |
| GET /calendar | `month=YYYY-MM` | 501 until built | profile |

Each text answer: up to 5000 characters.

## Sample responses

`POST /journals` today (analysis and safety check not built yet):

```json
{
  "journal": {
    "id": "665f1c2e9b1e8a0012345678",
    "localDate": "2026-11-29",
    "dayText": "I caught the morning train.",
    "upsetText": "Someone sat in my seat.",
    "excitingText": "The sunset was lovely.",
    "analysisStatus": "pending",
    "createdAt": "2026-11-29T10:00:00.000Z",
    "updatedAt": "2026-11-29T10:00:00.000Z"
  },
  "safety": { "status": "not_checked" },
  "help": { "service": "Tele MANAS", "numbers": ["14416", "1-800-891-4416"] }
}
```

`safety.status` is `triggered`, `no_match` or `not_checked`.
**Neither `no_match` nor `not_checked` means the user is safe.** Always show the Help button.

Errors always have this shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Check the highlighted fields.",
  "details": [{ "field": "body.dayText", "message": "This answer is required." }] } }
```

## Error codes

| Status | Codes |
|---|---|
| 400 | VALIDATION_ERROR, INVALID_JSON, FUTURE_DATE, BAD_REQUEST |
| 401 | AUTH_REQUIRED, INVALID_TOKEN, RECENT_LOGIN_REQUIRED |
| 403 | EMAIL_NOT_VERIFIED, SIGN_IN_METHOD_NOT_ALLOWED, ADULT_CONFIRMATION_REQUIRED, CONSENT_REQUIRED |
| 404 | NOT_FOUND, PROFILE_NOT_FOUND, JOURNAL_NOT_FOUND |
| 409 | PROFILE_EXISTS, JOURNAL_CHANGED, ACCOUNT_BEING_DELETED |
| 413 / 415 | BODY_TOO_LARGE / UNSUPPORTED_MEDIA_TYPE (some unreadable bodies use BAD_REQUEST) |
| 429 | RATE_LIMITED |
| 500 / 501 | SERVER_ERROR / NOT_IMPLEMENTED |
| 502 / 503 | AUTH_DELETE_FAILED / AUTH_UNAVAILABLE, DATABASE_UNAVAILABLE |

## Private ML service (proposed, for Shreya D)

`POST /analyze`, header `X-Service-Key`.

Request: `{ "dayText": "...", "upsetText": "", "excitingText": "..." }`

Response:

```json
{ "modelVersion": "mm-0.1",
  "thresholds": { "joy": 0.4 },
  "sentences": [{ "prompt": "day", "sentenceNumber": 1, "scores": { "joy": 0.8 } }] }
```

`scores` and `thresholds` contain all 28 labels (shortened here).
