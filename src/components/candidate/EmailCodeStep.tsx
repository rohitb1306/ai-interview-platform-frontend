"use client";

import { useEffect, useState } from "react";

import { ErrorText, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { CandidateApiError, messageFor, requestCode, verifyCode } from "@/lib/candidateApi";
import type { CandidateProfile } from "@/lib/types";

/** "Enter the code we emailed you" — verifies the address, registering or signing in. */
export function EmailCodeStep({
  email,
  fullName,
  initialResendIn,
  submitLabel = "Verify",
  onVerified,
  onChangeEmail,
}: {
  email: string;
  fullName?: string;
  initialResendIn: number;
  submitLabel?: string;
  onVerified: (profile: CandidateProfile) => void;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(initialResendIn);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setIsVerifying(true);
    setError(null);
    let profile: CandidateProfile;
    try {
      profile = await verifyCode(email, code, fullName);
    } catch (err) {
      setError(messageFor(err, "Could not verify the code."));
      setIsVerifying(false);
      return;
    }
    setIsVerifying(false);
    onVerified(profile);
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    try {
      const res = await requestCode(email);
      setResendIn(res.resend_after);
      setCode("");
      setNotice("We've sent a new code.");
    } catch (err) {
      if (err instanceof CandidateApiError && err.retryAfter) setResendIn(err.retryAfter);
      setError(messageFor(err, "Could not send a new code."));
    }
  }

  return (
    <form onSubmit={handleVerify} className="flex flex-col gap-5">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        We emailed a 6-digit code to <span className="font-medium">{email}</span>. It expires
        in 10 minutes.
      </p>
      <label className="flex flex-col gap-1.5 text-sm">
        Verification code
        <input
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className={`${inputClass} font-mono tracking-[0.4em]`}
        />
      </label>
      {notice && <p className="text-sm text-green-700 dark:text-green-400">{notice}</p>}
      {error && <ErrorText>{error}</ErrorText>}
      <button
        type="submit"
        disabled={isVerifying || code.length !== 6}
        className={`${primaryButtonClass} py-3`}
      >
        {isVerifying ? "Verifying..." : submitLabel}
      </button>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-neutral-600 dark:text-neutral-400">
        <button type="button" onClick={onChangeEmail} className="hover:underline">
          Use a different email
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={resendIn > 0}
          className="hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
        >
          {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
