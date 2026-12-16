import { clearDeviceCache } from "./devices";

type SessionEntry = {
  token: string | null;
  loginPromise: Promise<string> | null;
};

const sessions = new Map<string, SessionEntry>();

function getEntry(connectionId: string): SessionEntry {
  let entry = sessions.get(connectionId);
  if (!entry) {
    entry = { token: null, loginPromise: null };
    sessions.set(connectionId, entry);
  }
  return entry;
}

/**
 * Only one active Northbound session per user is allowed. If a token is
 * cached, reuse it. If a login is already in flight, share that promise so
 * concurrent calls never trigger two logins.
 */
export async function getOrCreateSessionToken(
  connectionId: string,
  login: () => Promise<string>,
): Promise<string> {
  const entry = getEntry(connectionId);
  if (entry.token) return entry.token;
  if (entry.loginPromise) return entry.loginPromise;

  const promise = login()
    .then((token) => {
      entry.token = token;
      return token;
    })
    .finally(() => {
      entry.loginPromise = null;
    });

  entry.loginPromise = promise;
  return promise;
}

export function invalidateSessionToken(connectionId: string): void {
  const entry = sessions.get(connectionId);
  if (entry) {
    entry.token = null;
  } else {
    sessions.delete(connectionId);
  }
}

export function clearSession(connectionId: string): void {
  sessions.delete(connectionId);
  clearDeviceCache(connectionId);
}
