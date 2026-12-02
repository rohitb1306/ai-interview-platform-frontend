"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  ErrorText,
  Muted,
  cardClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/ui";
import {
  CandidateApiError,
  clearCandidateSession,
  getCandidateMe,
  hasCandidateSession,
  messageFor,
  setCandidatePassword,
  signedInWithCode,
} from "@/lib/candidateApi";
import type { CandidateApplicationStatus, CandidateMe } from "@/lib/types";

const STATUS_TEXT: Record<CandidateApplicationStatus, string> = {
  PENDING: "Received — screening shortly",
  SCREENING: "Under review",
  SHORTLISTED: "Shortlisted — check your email for the interview link",
  REJECTED: "Not selected this time",
  INTERVIEW_IN_PROGRESS: "Interview in progress",
  COMPLETED: "Interview completed",
};

function PasswordForm({
  hasPassword,
  onSaved,
}: {
  hasPassword: boolean;
  onSaved: () => void;
}) {
  // Signing in with an emailed code allows a reset without the old password.
  const needsCurrent = hasPassword && !signedInWithCode();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setIsSaving(true);
    try {
      await setCandidatePassword(password, needsCurrent ? current : undefined);
      setSaved(true);
      setCurrent("");
      setPassword("");
      setConfirm("");
      onSaved();
    } catch (err) {
      setError(
        err instanceof CandidateApiError && Object.keys(err.fields).length > 0
          ? Object.values(err.fields).flat().join(" ")
          : messageFor(err)
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} flex flex-col gap-4`}>
      <h2 className="font-semibold">{hasPassword ? "Change password" : "Set a password"}</h2>
      {needsCurrent && (
        <label className="flex flex-col gap-1.5 text-sm">
          Current password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputClass}
          />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-sm">
        New password
        <input
          required
          type="password"
          autoComplete="new-password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        Confirm new password
        <input
          required
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className={inputClass}
        />
      </label>
      {error && <ErrorText>{error}</ErrorText>}
      {saved && <p className="text-sm text-green-700 dark:text-green-400">Password saved.</p>}
      <div>
        <button type="submit" disabled={isSaving} className={primaryButtonClass}>
          {isSaving ? "Saving..." : "Save password"}
        </button>
      </div>
    </form>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<CandidateMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasCandidateSession()) {
      router.replace("/login");
      return;
    }
    getCandidateMe()
      .then(setMe)
      .catch((err) => {
        if (err instanceof CandidateApiError && err.status === 401) router.replace("/login");
        else setError(messageFor(err, "Could not load your account."));
      });
  }, [router]);

  function signOut() {
    clearCandidateSession();
    router.replace("/login");
  }

  if (error) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <ErrorText>{error}</ErrorText>
      </main>
    );
  }
  if (!me) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <Muted>Loading...</Muted>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{me.full_name}</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{me.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/apply" className={primaryButtonClass}>
            Apply for a role
          </Link>
          <button type="button" onClick={signOut} className={secondaryButtonClass}>
            Sign out
          </button>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">My applications</h2>
        {me.applications.length === 0 ? (
          <Muted>You haven&apos;t applied for any roles yet.</Muted>
        ) : (
          me.applications.map((application) => (
            <div key={application.id} className={cardClass}>
              <p className="font-medium">{application.job_title}</p>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {STATUS_TEXT[application.status]}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Applied {formatDate(application.created_at)}
              </p>
            </div>
          ))
        )}
      </section>

      <PasswordForm
        hasPassword={me.has_password}
        onSaved={() => setMe({ ...me, has_password: true })}
      />
    </main>
  );
}
