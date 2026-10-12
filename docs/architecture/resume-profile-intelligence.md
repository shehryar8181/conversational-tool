# Resume / profile intelligence (M36)

Extends M19 professional profile with secure resume/CV import, user-reviewed extraction, and grounded use of approved facts under existing personalization consent.

## Relationship to M19

| Concern | Behavior |
| --- | --- |
| Profile storage | Same `user_professional_profiles` row (extended fields) |
| Personalization | Still **OFF** by default; resume save never enables it |
| Answer injection | Existing `selectProfileContext` / M19 path only |
| Resume pipeline | Separate temporary `resume_imports` records |

## Supported uploads

- PDF, DOCX, TXT
- Default size limit: 5 MiB (`RESUME_UPLOAD_MAX_BYTES`)
- Server-side extraction only; original files are not retained
- Upload alone never sends content to an AI provider

## API (authenticated session ownership)

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/v1/me/resume-imports` | Upload base64 document → extract text |
| GET | `/api/v1/me/resume-imports/pending` | Latest active import |
| GET | `/api/v1/me/resume-imports/:id` | Owner-scoped get |
| POST | `/api/v1/me/resume-imports/:id/analyze` | Requires `authorizeProviderAnalysis: true` |
| PUT | `/api/v1/me/resume-imports/:id/draft` | Edit structured draft |
| POST | `/api/v1/me/resume-imports/:id/confirm` | Save after conflict review |
| DELETE | `/api/v1/me/resume-imports/:id` | Discard; clears extracted text |

## Consent

1. Upload → text extraction only
2. Explicit AI analysis checkbox/consent before provider call
3. Explicit confirm before merging into the professional profile
4. M19 personalization remains a separate Settings toggle

## Desktop UI

Professional profile panel → **Import resume / CV** section with upload, AI disclosure, conflict review, confirm/discard.

## Out of scope

M37+ metering/entitlements, CRM, credential verification, permanent resume file storage, automatic enrichment without consent.
