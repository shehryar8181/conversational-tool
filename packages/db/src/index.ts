export {
  checkDatabaseHealth,
  type DatabaseHealthResult,
  type DatabaseHealthStatus,
} from './client/health.js';
export {
  closeSharedDatabase,
  createDatabase,
  getDatabase,
  setSharedDatabase,
  verifyDatabaseConnection,
  type AppDatabase,
  type DatabaseHandle,
} from './client/index.js';
export { withTransaction, type TransactionClient } from './client/transaction.js';
export {
  DatabaseError,
  mapDatabaseError,
  type DatabaseErrorCode,
} from './errors/database-error.js';
export { normalizeEmail } from './lib/email-normalize.js';
export { createId } from './lib/identifiers.js';
export { toWorkspaceSlug } from './lib/slug.js';
export { utcNow } from './lib/timestamps.js';
export {
  createUserWithPersonalWorkspace,
  type CreateUserWithPersonalWorkspaceInput,
  type CreateUserWithPersonalWorkspaceResult,
} from './repositories/onboarding.js';
export {
  findUserAuthStatusByEmail,
  findUserAuthStatusById,
  type UserAuthStatusRow,
} from './repositories/auth-user-lookup.js';
export {
  UsersRepository,
  type CreateUserInput,
  type UpdateUserInput,
  type UpdateUserProfileInput,
  type AdminUserListSort,
  type ListUsersForAdminInput,
  type ListUsersForAdminResult,
} from './repositories/users-repository.js';
export {
  WorkspaceMembersRepository,
  type AddWorkspaceMemberInput,
} from './repositories/workspace-members-repository.js';
export {
  WorkspacesRepository,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
} from './repositories/workspaces-repository.js';
export {
  DevicesRepository,
  type CreateDeviceInput,
  type DevicePlatform,
  type UpdateDeviceMetadataInput,
} from './repositories/devices-repository.js';
export {
  ProfessionalProfileRepository,
  type UpsertProfessionalProfileInput,
} from './repositories/professional-profile-repository.js';
export { ResumeImportRepository } from './repositories/resume-import-repository.js';
export {
  AiUsageEventsRepository,
  type AiUsageAggregateFilters,
  type AiUsageAggregateResult,
  type AiUsageGroupByDimension,
  type AiUsageGroupedAggregateRow,
  type AiUsageTimeBucket,
  type AiUsageTimeSeriesRow,
  type InsertAiUsageEventInput,
} from './repositories/ai-usage-events-repository.js';
export {
  EntitlementAssignmentsRepository,
  acquireUserQuotaLock,
  advisoryLockKeyForUser,
  acquirePaddleWebhookEventLock,
  advisoryLockKeyForPaddleEventId,
} from './repositories/entitlement-assignments-repository.js';
export {
  AiQuotaReservationsRepository,
  type InsertQuotaReservationInput,
  type QuotaReservationStatus,
} from './repositories/ai-quota-reservations-repository.js';
export {
  PromptVersionsRepository,
  type CreatePromptDraftInput,
} from './repositories/prompt-versions-repository.js';
export {
  ModelRoutingOverridesRepository,
  RoutingRevisionConflictError,
  type UpsertModelRoutingOverrideInput,
} from './repositories/model-routing-overrides-repository.js';
export {
  ConversationHistoryRepository,
  MAX_TURN_SEARCH_SESSION_MATCHES,
  MAX_TURNS_PER_SESSION_DETAIL,
  type EnsureConversationSessionInput,
  type ListConversationSessionsInput,
  type ListConversationSessionsResult,
  type RecordConversationTurnInput,
} from './repositories/conversation-history-repository.js';
export {
  ensurePersonalWorkspaceForUser,
  type PersonalWorkspaceResult,
} from './repositories/personal-workspace.js';
export {
  getWorkspaceMembership,
  requireWorkspaceMembership,
  type WorkspaceMembershipContext,
} from './repositories/workspace-access.js';
export {
  listUserWorkspaceMemberships,
  type UserWorkspaceMembership,
} from './repositories/user-workspaces.js';
export {
  AdminUsersRepository,
  type AdminRole,
  type AdminStatus,
  type CreateAdminUserInput,
  type UpdateAdminUserStatusInput,
} from './repositories/admin-users-repository.js';
export {
  AdminAuditRepository,
  ADMIN_AUDIT_ACTIONS,
  ADMIN_AUDIT_TARGET_TYPES,
  ADMIN_SECURITY_EVENT_ACTIONS,
  sanitizeAdminAuditMetadata,
  type AdminAuditAction,
  type AdminAuditSearchFilters,
  type AdminAuditTargetType,
  type CreateAdminAuditLogInput,
} from './repositories/admin-audit-repository.js';
export {
  bootstrapInitialAdmin,
  isBootstrapError,
  isDatabaseBootstrapFailure,
  BootstrapError,
  type BootstrapEnvironment,
  type BootstrapInitialAdminInput,
  type BootstrapInitialAdminResult,
} from './admin/bootstrap-initial-admin.js';
export {
  NotificationDeliveriesRepository,
  type CreateNotificationDeliveryInput,
  type NotificationDeliveryRecord,
  type NotificationDeliveryStatus,
} from './repositories/notification-deliveries-repository.js';
export {
  PrivacyRequestsRepository,
  PRIVACY_EXPORT_MAX_ARTIFACT_BYTES,
  PRIVACY_EXPORT_SCHEMA_VERSION,
  type PrivacyDeletionStatus,
  type PrivacyExportStatus,
} from './repositories/privacy-requests-repository.js';
export {
  DATA_CATEGORIES,
  DATA_CATEGORY_REGISTRY,
  RETENTION_POLICIES,
  type DataCategoryDefinition,
  type DataCategoryId,
  type DeletionDisposition,
  type ExportEligibility,
} from './privacy/data-inventory.js';
export {
  buildPrivacyExportSnapshot,
  type BuiltPrivacyExport,
} from './privacy/build-export.js';
export {
  purgeAccountData,
  runPrivacyRetentionCleanup,
  type PurgePhaseResult,
  type PurgePhaseStatus,
} from './privacy/purge-account.js';
export {
  processPrivacyDeletionRequest,
  processPrivacyExportRequest,
  processPrivacyRetentionPass,
} from './privacy/process-privacy-jobs.js';
export { ProductAnalyticsRepository } from './repositories/product-analytics-repository.js';
export * from './schema/index.js';
export {
  ensureMigratedTestDatabase,
  resetTestDatabaseSchema,
  truncateAllTables,
} from './testing/test-database.js';
