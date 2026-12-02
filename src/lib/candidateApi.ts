import type {
  ApplyResponse,
  CandidateAuthResponse,
  CandidateMe,
  CandidateProfile,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";
const CANDIDATE_BASE = `${API_BASE}/candidates`;

const ACCESS_KEY = "candidate_access";
const REFRESH_KEY = "candidate_refresh";

export class CandidateApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** DRF field errors, e.g. { password: ["This password is too common."] } */
    public fields: Record<string, string[]> = {},
    public retryAfter?: number
  ) {
    super(message);
  }
}

function toError(body: unknown, status: number): CandidateApiError {
  const fields: Record<string, string[]> = {};
  let message = `Request failed with status ${status}`;
  let retryAfter: number | undefined;
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    for (const [key, value] of Object.entries(b)) {
      if (Array.isArray(value)) fields[key] = value.map(String);
    }
    const firstField = Object.values(fields)[0];
    if (typeof b.detail === "string") message = b.detail;
    else if (firstField) message = firstField[0];
    if (typeof b.retry_after === "number") retryAfter = b.retry_after;
  }
  return new CandidateApiError(message, status, fields, retryAfter);
}

/** Turn any thrown value into a message a candidate can act on. */
export function messageFor(err: unknown, fallback = "Something went wrong."): string {
  if (err instanceof TypeError) return "Could not reach the server. Please try again.";
  return err instanceof Error ? err.message : fallback;
}

export function hasCandidateSession(): boolean {
  return typeof window !== "undefined" && !!localStorage.getItem(REFRESH_KEY);
}

export function clearCandidateSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function storeSession(auth: CandidateAuthResponse): CandidateProfile {
  localStorage.setItem(ACCESS_KEY, auth.access);
  localStorage.setItem(REFRESH_KEY, auth.refresh);
  return auth.candidate;
}

/** True when this session was opened with an emailed code (lets a forgotten password be reset). */
export function signedInWithCode(): boolean {
  const access = localStorage.getItem(ACCESS_KEY);
  if (!access) return false;
  try {
    const payload = JSON.parse(atob(access.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.amr === "otp";
  } catch {
    return false;
  }
}

async function publicPost<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${CANDIDATE_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw toError(data, res.status);
  return data as T;
}

async function refreshAccessToken(): Promise<boolean> {
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!refresh) return false;
  const res = await fetch(`${CANDIDATE_BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return false;
  const body = await res.json();
  localStorage.setItem(ACCESS_KEY, body.access);
  return true;
}

async function authedFetch<T>(url: string, init: RequestInit = {}, retry = true): Promise<T> {
  const access = localStorage.getItem(ACCESS_KEY);
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
      ...init.headers,
    },
  });

  if (res.status === 401) {
    if (retry && (await refreshAccessToken())) return authedFetch<T>(url, init, false);
    clearCandidateSession();
    throw new CandidateApiError("Your session has expired. Please sign in again.", 401);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) throw toError(body, res.status);
  return body as T;
}

export const requestCode = (email: string) =>
  publicPost<{ detail: string; resend_after: number }>("/auth/otp/request", { email });

/** Verify the emailed code. Registers the account on first use, then signs in. */
export async function verifyCode(
  email: string,
  code: string,
  fullName?: string
): Promise<CandidateProfile> {
  const auth = await publicPost<CandidateAuthResponse>("/auth/otp/verify", {
    email,
    code,
    ...(fullName ? { full_name: fullName } : {}),
  });
  return storeSession(auth);
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<CandidateProfile> {
  return storeSession(
    await publicPost<CandidateAuthResponse>("/auth/login", { email, password })
  );
}

export const getCandidateMe = () => authedFetch<CandidateMe>(`${CANDIDATE_BASE}/me`);

export const setCandidatePassword = (password: string, currentPassword?: string) =>
  authedFetch<CandidateProfile>(`${CANDIDATE_BASE}/me/password`, {
    method: "POST",
    body: JSON.stringify({
      password,
      ...(currentPassword ? { current_password: currentPassword } : {}),
    }),
  });

/** Submit an application as the signed-in candidate (multipart: job_id, resume_file, full_name, password?). */
export const applyToJob = (formData: FormData) =>
  authedFetch<ApplyResponse>(`${API_BASE}/applications/apply`, {
    method: "POST",
    body: formData,
  });
