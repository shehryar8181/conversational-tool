# AI prompt management (M40)

Centralized, versioned registry for trusted system/developer prompt instructions.

## Source of truth

1. **Registry + defaults** — `@project/prompts` (source-controlled)
2. **Published overrides** — `prompt_versions` + `prompt_active_versions` (optional)
3. **Runtime cache** — `promptRuntime` hydrated by the API on route registration, after publish/rollback/restore, and on a short soft-refresh interval so sibling API processes converge without restart

Removing an active override restores the registered default. Drafts never affect production resolution.

`detection.system` and `answer.system` `maxContentChars` match the provider `maxInstructionsChars` bound (8,000) so admin publish cannot create instructions the text provider will reject.

## Migrated prompts

| Key | Capability |
| --- | --- |
| `detection.system` | Question detection |
| `answer.system` | Answer generation (+ humanization prose) |
| `translation.system` | Translation (with `{{sourceHint}}`, `{{targetLanguage}}`, `{{formalityHint}}`) |
| `language_barrier.suggest_reply.system` | Suggested reply |
| `resume.extraction.system` | Resume extraction |

**Still code-owned (not admin-editable prose):** mode guidance builders, answer input assembly, detection input assembly, output JSON schemas, meeting/client explicit UI instruction strings, legacy unused `assistance/prompt.ts`.

## Evaluation order with other gates

Auth → feature flags (M39) → entitlements/quotas (M38) → prompt resolve → provider (M16) → metering (M37).

## Admin API

Requires `prompts:read` / `prompts:manage`:

- `GET /api/v1/admin/prompts`
- `GET /api/v1/admin/prompts/:promptKey`
- `GET /api/v1/admin/prompts/:promptKey/versions`
- `PUT /api/v1/admin/prompts/:promptKey/draft`
- `POST /api/v1/admin/prompts/:promptKey/preview`
- `POST /api/v1/admin/prompts/versions/:versionId/publish`
- `POST /api/v1/admin/prompts/versions/:versionId/rollback`
- `POST /api/v1/admin/prompts/:promptKey/restore-default`

Admin UI: `/admin/prompts` and `/admin/prompts/[promptKey]`.

## Metering

`ai_usage_events.prompt_key` / `prompt_version` are optional nullable identifiers. Never store rendered prompts or personal content.
