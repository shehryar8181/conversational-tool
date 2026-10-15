/**
 * Canonical personal/account-linked data inventory (M50).
 * Source-controlled dispositions — not a second database schema.
 */

export const DATA_CATEGORIES = [
  'account_profile',
  'auth_credentials',
  'auth_sessions',
  'auth_verifications',
  'devices',
  'workspaces',
  'professional_profile',
  'resume_imports',
  'conversation_history',
  'ai_usage_events',
  'quota_reservations',
  'entitlement_assignments',
  'notification_deliveries',
  'admin_grants',
  'admin_audit_logs',
  'prompt_actor_metadata',
  'model_routing_actor_metadata',
  'privacy_export_artifacts',
  'electron_local_prefs',
  'observability_logs',
  'observability_error_events',
  'product_analytics_events',
  'paddle_checkout_attempts',
  'paddle_webhook_events',
  'paddle_subscriptions',
] as const;

export type DataCategoryId = (typeof DATA_CATEGORIES)[number];

export type DeletionDisposition =
  | 'delete'
  | 'anonymize'
  | 'scrub'
  | 'retain'
  | 'local_only'
  | 'external_boundary';

export type ExportEligibility = 'include' | 'exclude' | 'metadata_only';

export interface DataCategoryDefinition {
  readonly id: DataCategoryId;
  readonly description: string;
  readonly purpose: string;
  readonly storage: string;
  readonly export: ExportEligibility;
  readonly deletion: DeletionDisposition;
  readonly retentionPolicyKey: string;
  readonly notes: string;
}

export const DATA_CATEGORY_REGISTRY: readonly DataCategoryDefinition[] = [
  {
    id: 'account_profile',
    description: 'Email, display name, avatar, verification, status',
    purpose: 'Account identity and access',
    storage: 'users',
    export: 'include',
    deletion: 'anonymize',
    retentionPolicyKey: 'account_deletion',
    notes: 'Soft-delete + email anonymization; row retained for FK integrity during purge',
  },
  {
    id: 'auth_credentials',
    description: 'Password hashes / provider credential rows',
    purpose: 'Authentication',
    storage: 'auth_accounts',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Never exported; deleted on account purge',
  },
  {
    id: 'auth_sessions',
    description: 'Session tokens and metadata',
    purpose: 'Signed-in sessions',
    storage: 'auth_sessions',
    export: 'metadata_only',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Tokens never exported; revoked then deleted',
  },
  {
    id: 'auth_verifications',
    description: 'Email verification / password-reset tokens',
    purpose: 'Credential lifecycle',
    storage: 'auth_verifications',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'verification_ttl',
    notes: 'Matched by email identifier; expired rows also cleaned by retention job',
  },
  {
    id: 'devices',
    description: 'Registered device metadata',
    purpose: 'Device management',
    storage: 'devices',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Revoke then hard-delete',
  },
  {
    id: 'workspaces',
    description: 'Personal workspace membership and workspace row',
    purpose: 'Workspace membership',
    storage: 'workspaces, workspace_members',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'PERSONAL workspaces soft-deleted then membership removed; TEAM memberships removed only',
  },
  {
    id: 'professional_profile',
    description: 'Approved career facts and personalization flag',
    purpose: 'Optional AI personalization context',
    storage: 'user_professional_profiles',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Distinct from turning personalization OFF',
  },
  {
    id: 'resume_imports',
    description: 'Extracted text, drafts, consent timestamps (no original file bytes)',
    purpose: 'Resume import workflow',
    storage: 'resume_imports',
    export: 'metadata_only',
    deletion: 'delete',
    retentionPolicyKey: 'resume_import_ttl',
    notes: 'Original files are not retained; TTL cleanup for stale imports',
  },
  {
    id: 'conversation_history',
    description: 'Conversation sessions and finalized turns',
    purpose: 'History for the account',
    storage: 'conversation_sessions, conversation_turns',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Hard-delete turns then sessions owned by the user',
  },
  {
    id: 'ai_usage_events',
    description: 'Metering measurements without prompts/answers',
    purpose: 'Usage accounting',
    storage: 'ai_usage_events',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Deleted after quota reservations for the user are cleared',
  },
  {
    id: 'quota_reservations',
    description: 'Quota reservation windows',
    purpose: 'Entitlement enforcement',
    storage: 'ai_quota_reservations',
    export: 'metadata_only',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Cleared before usage events when needed',
  },
  {
    id: 'entitlement_assignments',
    description: 'Assigned entitlement policy keys',
    purpose: 'Access limits',
    storage: 'entitlement_assignments',
    export: 'include',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Policy catalog itself is not user data',
  },
  {
    id: 'notification_deliveries',
    description: 'Email outbox recipient and template variables',
    purpose: 'Transactional email delivery',
    storage: 'notification_deliveries',
    export: 'metadata_only',
    deletion: 'scrub',
    retentionPolicyKey: 'account_deletion',
    notes: 'Scrub recipient_email and variables_json; delivered mailbox copies are external',
  },
  {
    id: 'admin_grants',
    description: 'Platform admin grants',
    purpose: 'Administration',
    storage: 'admin_users',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes: 'Removed before completing customer deletion when present',
  },
  {
    id: 'admin_audit_logs',
    description: 'Administrative audit events',
    purpose: 'Security accountability',
    storage: 'admin_audit_logs',
    export: 'exclude',
    deletion: 'retain',
    retentionPolicyKey: 'admin_audit_retain',
    notes: 'Retained for security accountability; actor FK restrict; not customer-visible',
  },
  {
    id: 'prompt_actor_metadata',
    description: 'created_by / published_by on prompt versions',
    purpose: 'Operational prompt management',
    storage: 'prompt_versions',
    export: 'exclude',
    deletion: 'anonymize',
    retentionPolicyKey: 'account_deletion',
    notes: 'Actor columns set null (existing FK policy)',
  },
  {
    id: 'model_routing_actor_metadata',
    description: 'updated_by on routing overrides',
    purpose: 'Operational routing',
    storage: 'model_routing_overrides',
    export: 'exclude',
    deletion: 'anonymize',
    retentionPolicyKey: 'account_deletion',
    notes: 'Actor column set null',
  },
  {
    id: 'privacy_export_artifacts',
    description: 'Generated export JSON artifacts',
    purpose: 'Customer data export',
    storage: 'privacy_export_requests.artifact_json',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'export_artifact_ttl',
    notes: 'Expired or invalidated on account deletion',
  },
  {
    id: 'electron_local_prefs',
    description: 'Desktop localStorage preferences and auth cookies',
    purpose: 'Desktop UX / session',
    storage: 'Electron userData / localStorage',
    export: 'exclude',
    deletion: 'local_only',
    retentionPolicyKey: 'local_device',
    notes: 'Server cannot erase offline devices; app clears account cookies on next sign-out/deletion observation',
  },
  {
    id: 'observability_logs',
    description: 'Structured process logs (stdout/stderr JSON lines)',
    purpose: 'Operational diagnosis (M51)',
    storage: 'Process stdout/stderr; deployment log sinks if configured externally',
    export: 'exclude',
    deletion: 'external_boundary',
    retentionPolicyKey: 'observability_ephemeral',
    notes:
      'Logs are redacted and must not contain prompts/transcripts/secrets. Not included in user exports. External log sink retention is outside application control.',
  },
  {
    id: 'observability_error_events',
    description: 'Captured unexpected error events (local buffer; optional remote webhook)',
    purpose: 'Unexpected failure diagnosis (M51)',
    storage: 'In-process buffer; optional OBSERVABILITY_ERROR_REPORT_URL',
    export: 'exclude',
    deletion: 'external_boundary',
    retentionPolicyKey: 'observability_ephemeral',
    notes:
      'Events use correlation IDs and sanitized messages only. Remote delivery disabled by default. Provider-side copies are not erasable via M50 unless a verified mechanism exists.',
  },
  {
    id: 'product_analytics_events',
    description: 'Allowlisted product adoption events (consent-gated)',
    purpose: 'Aggregate product analytics (M52)',
    storage: 'product_analytics_events; users.product_analytics_enabled',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'product_analytics_ttl',
    notes:
      'Defaults OFF. No prompts/transcripts/PII. Deleted on account purge; expired by retention cleanup (365d).',
  },
  {
    id: 'paddle_checkout_attempts',
    description: 'Local Paddle checkout attempt correlation (plan id, transaction id, status)',
    purpose: 'Sandbox checkout correlation (M59); not payment card data',
    storage: 'paddle_checkout_attempts',
    export: 'metadata_only',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes:
      'No raw Paddle payloads or secrets. Deleted on account purge. External Paddle records are outside this boundary.',
  },
  {
    id: 'paddle_webhook_events',
    description: 'Verified Paddle webhook event ids and processing outcome',
    purpose: 'Idempotent webhook processing (M59/M60)',
    storage: 'paddle_webhook_events',
    export: 'exclude',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes:
      'Stores provider event id + type + correlation only. No raw payloads. Deleted with related checkout attempts on purge.',
  },
  {
    id: 'paddle_subscriptions',
    description: 'Local Paddle subscription status and plan correlation',
    purpose: 'Subscription lifecycle and entitlement sync (M60)',
    storage: 'paddle_subscriptions',
    export: 'metadata_only',
    deletion: 'delete',
    retentionPolicyKey: 'account_deletion',
    notes:
      'No raw provider payloads. External Paddle subscription records remain outside this boundary.',
  },
] as const;

export const RETENTION_POLICIES = {
  account_deletion: {
    key: 'account_deletion',
    description: 'Removed or anonymized when an account deletion request completes',
    durationMs: null,
  },
  resume_import_ttl: {
    key: 'resume_import_ttl',
    description: 'Stale resume imports expire (default 24h via RESUME_IMPORT_TTL_HOURS)',
    durationMs: 24 * 60 * 60 * 1000,
  },
  verification_ttl: {
    key: 'verification_ttl',
    description: 'Expired auth verification rows are deleted by retention cleanup',
    durationMs: null,
  },
  export_artifact_ttl: {
    key: 'export_artifact_ttl',
    description: 'Ready exports expire after 24 hours',
    durationMs: 24 * 60 * 60 * 1000,
  },
  admin_audit_retain: {
    key: 'admin_audit_retain',
    description: 'Admin audit logs retained for security accountability',
    durationMs: null,
  },
  local_device: {
    key: 'local_device',
    description: 'Local Electron data cleared only when the device observes deletion',
    durationMs: null,
  },
  observability_ephemeral: {
    key: 'observability_ephemeral',
    description:
      'In-process metric/error buffers are process-lifetime; log sinks follow deployment rotation',
    durationMs: null,
  },
  product_analytics_ttl: {
    key: 'product_analytics_ttl',
    description: 'Product analytics events expire after 365 days',
    durationMs: 365 * 24 * 60 * 60 * 1000,
  },
} as const;
