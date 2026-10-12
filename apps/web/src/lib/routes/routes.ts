export const routes = {
  home: '/',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  verifyEmail: '/verify-email',
  app: '/app',
  account: '/app/account',
  accountProfile: '/app/account/profile',
  accountSecurity: '/app/account/security',
  accountUsage: '/app/account/usage',
  accountPreferences: '/app/account/preferences',
  accountProfessionalProfile: '/app/account/professional-profile',
  workspaces: '/app/workspaces',
  devices: '/app/devices',
  sessions: '/app/sessions',
} as const;

export type AppRoute = (typeof routes)[keyof typeof routes];
