import { session as electronSession, type Session } from 'electron';

const AUTH_PARTITION = 'persist:desktop-auth';

export function getDesktopAuthSession(): Session {
  return electronSession.fromPartition(AUTH_PARTITION);
}
