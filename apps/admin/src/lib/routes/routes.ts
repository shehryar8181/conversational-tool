export const routes = {
  home: '/',
  login: '/login',
  accessDenied: '/access-denied',
  admin: '/admin',
  analytics: '/admin/analytics',
  prompts: '/admin/prompts',
  promptDetail: (promptKey: string) => `/admin/prompts/${encodeURIComponent(promptKey)}`,
  models: '/admin/models',
  users: '/admin/users',
  userDetail: (userId: string) => `/admin/users/${encodeURIComponent(userId)}`,
} as const;
