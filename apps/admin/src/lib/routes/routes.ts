export const routes = {
  home: '/',
  login: '/login',
  accessDenied: '/access-denied',
  admin: '/admin',
  prompts: '/admin/prompts',
  promptDetail: (promptKey: string) => `/admin/prompts/${encodeURIComponent(promptKey)}`,
  models: '/admin/models',
} as const;
