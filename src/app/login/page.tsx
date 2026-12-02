"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ErrorText, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmailCodeStep } from "@/components/candidate/EmailCodeStep";
import {
  CandidateApiError,
  hasCandidateSession,
  loginWithPassword,
  messageFor,
  requestCode,
} from "@/lib/candidateApi";

type Mode = "password" | "code";

export default function CandidateLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codeSentIn, setCodeSentIn] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (hasCandidateSession()) router.replace("/account");
  }, [router]);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setCodeSentIn(null);
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await loginWithPassword(email, password);
      router.replace("/account");
    } catch (err) {
      setError(messageFor(err, "Sign in failed."));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSendCode(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      const res = await requestCode(email);
      setCodeSentIn(res.resend_after);
    } catch (err) {
      if (err instanceof CandidateApiError && err.retryAfter) {
        setCodeSentIn(err.retryAfter);
      } else {
        setError(messageFor(err, "Could not send a code."));
      }
    } finally {
      setIsBusy(false);
    }
  }

  const tabClass = (active: boolean) =>
    `flex-1 rounded-full px-4 py-2 text-sm transition ${
      active
        ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
        : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-900"
    }`;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold">Candidate sign in</h1>
      <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
        Track your applications. New here?{" "}
        <Link href="/apply" className="underline">
          Apply for a role
        </Link>
      </p>

      <div className="mt-8 flex gap-1 rounded-full border border-neutral-200 p-1 dark:border-neutral-800">
        <button type="button" onClick={() => switchMode("password")} className={tabClass(mode === "password")}>
          Password
        </button>
        <button type="button" onClick={() => switchMode("code")} className={tabClass(mode === "code")}>
          Email code
        </button>
      </div>

      <div className="mt-6">
        {mode === "code" && codeSentIn !== null ? (
          <EmailCodeStep
            email={email}
            initialResendIn={codeSentIn}
            submitLabel="Sign in"
            onVerified={() => router.replace("/account")}
            onChangeEmail={() => setCodeSentIn(null)}
          />
        ) : (
          <form
            onSubmit={mode === "password" ? handlePasswordLogin : handleSendCode}
            className="flex flex-col gap-5"
          >
            <label className="flex flex-col gap-1.5 text-sm">
              Email
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </label>
            {mode === "password" && (
              <label className="flex flex-col gap-1.5 text-sm">
                Password
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
            {error && <ErrorText>{error}</ErrorText>}
            <button type="submit" disabled={isBusy} className={`${primaryButtonClass} py-3`}>
              {isBusy
                ? "Please wait..."
                : mode === "password"
                  ? "Sign in"
                  : "Email me a code"}
            </button>
            {mode === "password" && (
              <button
                type="button"
                onClick={() => switchMode("code")}
                className="text-sm text-neutral-600 hover:underline dark:text-neutral-400"
              >
                Forgot your password? Sign in with an email code
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
