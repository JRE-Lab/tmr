// src/lib/auth.ts
// Client-side session: the bearer token + username live in localStorage. The API
// layer attaches the token and, on a 401, clears the session and fires
// UNAUTHORIZED_EVENT so the app shell swaps to the login splash. When the server
// has auth disabled, no 401 ever fires and the login screen is never shown.

const TOKEN_KEY = "tmr_token";
const USER_KEY = "tmr_user";

export const UNAUTHORIZED_EVENT = "tmr:unauthorized";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getUser(): string | null {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

export function setSession(token: string, user: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, user);
  } catch {
    // storage unavailable (private mode) — token stays in memory for this load only
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export function notifyUnauthorized(): void {
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
}
