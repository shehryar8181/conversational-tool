# User context / profile intelligence (M19)

Explicit, user-owned professional context that can optionally personalize M17 answers. Profile personalization is opt-in, editable, and never inferred from microphone audio or transcripts.

## Separation of concerns

| Concept                 | Source                             | Used for                        |
| ----------------------- | ---------------------------------- | ------------------------------- |
| Account identity        | `users` (`/api/v1/me`)             | Email, display name, auth       |
| Professional context    | `user_professional_profiles` (M19) | Optional answer personalization |
| Conversation history    | Not persisted (M30/M31 later)      | Transient stream context only   |
| Resume upload / extract | `resume_imports` + profile fields (M36) | Explicit import → review → save |

## Schema

Table: `user_professional_profiles`

- One row per authenticated user (`user_id` unique, FK → `users.id` ON DELETE CASCADE)
- Optional text fields: summary, role, industry, education, goals
- Bounded JSON lists: skills, projects `{title,description}`, achievements
- M36 lists: experiences, certifications, languages, links
- `personalization_enabled` boolean, **default false**
- Timestamps: `created_at`, `updated_at`
- Resume imports: see [resume-profile-intelligence.md](./resume-profile-intelligence.md)

Account email/display name are not duplicated here.

## API (authenticated session identity only)

| Method | Path                                              | Behavior                                                      |
| ------ | ------------------------------------------------- | ------------------------------------------------------------- |
| GET    | `/api/v1/me/professional-profile`                 | Profile or `{ profile: null, personalizationEnabled: false }` |
| PUT    | `/api/v1/me/professional-profile`                 | Upsert allowlisted fields                                     |
| PATCH  | `/api/v1/me/professional-profile/personalization` | Toggle personalization preference                             |
| DELETE | `/api/v1/me/professional-profile`                 | Permanent delete for the signed-in user                       |

Ownership comes from the session. Client-supplied `userId` / `id` fields are rejected by strict Zod schemas.

## Desktop UI

- Profile menu → **Professional profile** form (optional fields, Save / Discard / Delete)
- Settings → **Use my profile to personalize answers** (off by default)
- First enable requires an explicit disclosure acknowledgment (separate from microphone / automatic-answer disclosure)
- Sign-out clears transient client profile state

## Answer integration

```text
Eligible M15 question
  → load owner profile once (server identity)
  → if personalization enabled and profile has facts:
        selectRelevantProfileContext(question)
  → M17 AnswerEngine (+ M18 humanization)
  → M16 TextModelProvider
```

- Profile facts are never accepted from the renderer with an answer request.
- Selection is deterministic (keyword/category heuristics) — no extra model call.
- Selected context is bounded (`MAX_PROFILE_CONTEXT_CHARS`) and clearly marked as user-provided / unverified.
- Skills are labeled so they are not treated as proof of project ownership.
- If personalization is off, the profile is empty, or nothing is relevant, M17 behaves as before.
- Profile load failure fails closed (no stale / other-user data). In-flight generations keep their immutable snapshot; later requests see updates/deletes.

## Privacy and logging

- Store only user-entered fields.
- Do not auto-update the profile from speech.
- Do not log profile text, transcripts, answers, cookies, or API keys.
- Do not expose profiles in admin APIs.
- Deletion removes the application DB row; this does not claim erasure of external provider processing or infrastructure backups.

## Tests

- DB: `packages/db` professional-profile integration tests
- API: `apps/api/test/integration/professional-profile.integration.test.ts`
- Context selection / prompts: `packages/ai` profile-context + answer prompt tests
- Desktop: shell profile navigation + draft helpers

## Live provider note

Automated tests use mocks / provider-free paths. Live answer-personalization quality against OpenAI is **not** claimed here when API credits are unavailable.

## Out of scope

M20 Behavioral Interview Mode reuses this profile selection for STAR-oriented answers (see [behavioral-interview-mode.md](./behavioral-interview-mode.md)). M36 adds resume import with explicit review/consent (see [resume-profile-intelligence.md](./resume-profile-intelligence.md)). Still out of scope: admin profile browsing and automatic enrichment without consent.
