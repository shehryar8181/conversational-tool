export const routes = {
  home: '/',
  login: '/login',
  accessDenied: '/access-denied',
  admin: '/admin',
  analytics: '/admin/analytics',
  audit: '/admin/audit',
  prompts: '/admin/prompts',
  promptDetail: (promptKey: string) => `/admin/prompts/${encodeURIComponent(promptKey)}`,
  models: '/admin/models',
  users: '/admin/users',
  userDetail: (userId: string) => `/admin/users/${encodeURIComponent(userId)}`,
  supportUser: (userId: string) => `/admin/support/${encodeURIComponent(userId)}`,
} as const;
