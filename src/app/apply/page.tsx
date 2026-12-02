"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ErrorText, inputClass, primaryButtonClass } from "@/components/admin/ui";
import { EmailCodeStep } from "@/components/candidate/EmailCodeStep";
import { listJobs } from "@/lib/api";
import {
  CandidateApiError,
  applyToJob,
  clearCandidateSession,
  getCandidateMe,
  hasCandidateSession,
  messageFor,
  requestCode,
} from "@/lib/candidateApi";
import type { CandidateProfile, JobPosition } from "@/lib/types";

const ALLOWED_EXTENSIONS = [".pdf", ".docx"];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

// details -> (code, when signed out) -> (password, when the account has none) -> done
type Step = "details" | "code" | "password" | "done";

function validateFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return "Resume must be a .pdf or .docx file.";
  }
  if (file.size > MAX_SIZE_BYTES) {
    return "Resume must be 5MB or smaller.";
  }
  return null;
}

export default function ApplyPage() {
  const [jobs, setJobs] = useState<JobPosition[]>([]);
  const [jobId, setJobId] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [step, setStep] = useState<Step>("details");
  const [resendAfter, setResendAfter] = useState(60);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listJobs()
      .then((data) => {
        setJobs(data);
        if (data.length > 0) setJobId(data[0].id);
      })
      .catch(() => setError("Could not load open roles. Is the backend running?"));

    if (hasCandidateSession()) {
      getCandidateMe()
        .then((me) => {
          setProfile(me);
          setFullName(me.full_name);
          setEmail(me.email);
        })
        .catch(() => clearCandidateSession());
    }
  }, []);

  function handleFile(candidate: File | null) {
    if (!candidate) {
      setFile(null);
      setFileError(null);
      return;
    }
    const fileProblem = validateFile(candidate);
    setFileError(fileProblem);
    setFile(fileProblem ? null : candidate);
  }

  function signOut() {
    clearCandidateSession();
    setProfile(null);
    setEmail("");
  }

  async function submitApplication(newPassword?: string) {
    if (!file || !jobId) return;
    setIsBusy(true);
    setError(null);
    setPasswordError(null);
    try {
      const formData = new FormData();
      formData.append("job_id", jobId);
      formData.append("full_name", fullName);
      formData.append("resume_file", file);
      if (newPassword) formData.append("password", newPassword);
      await applyToJob(formData);
      setStep("done");
    } catch (err) {
      if (err instanceof CandidateApiError && err.fields.password) {
        setPasswordError(err.fields.password.join(" "));
        setStep("password");
      } else {
        if (err instanceof CandidateApiError && err.status === 401) setProfile(null);
        setError(messageFor(err));
        setStep("details");
      }
    } finally {
      setIsBusy(false);
    }
  }

  function continueAs(signedIn: CandidateProfile) {
    setProfile(signedIn);
    if (signedIn.has_password) {
      submitApplication();
    } else {
      setStep("password");
    }
  }

  async function handleDetailsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !jobId) return;
    if (profile) {
      continueAs(profile);
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const res = await requestCode(email);
      setResendAfter(res.resend_after);
      setStep("code");
    } catch (err) {
      if (err instanceof CandidateApiError && err.retryAfter) {
        // A code was sent moments ago; let them enter it.
        setResendAfter(err.retryAfter);
        setStep("code");
      } else {
        setError(messageFor(err, "Could not send a verification code."));
      }
    } finally {
      setIsBusy(false);
    }
  }

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setPasswordError("Passwords don't match.");
      return;
    }
    submitApplication(password);
  }

  if (step === "done") {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="w-full rounded-2xl border border-neutral-200 p-8 dark:border-neutral-800">
          <h1 className="text-xl font-semibold">Application Received!</h1>
          <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
            We are analyzing your profile. If it matches the criteria, check
            your email inbox for your interview access link.
          </p>
          <Link href="/account" className={`${primaryButtonClass} mt-6 inline-block`}>
            Track your applications
          </Link>
        </div>
      </main>
    );
  }

  if (step === "code") {
    return (
      <main className="mx-auto w-full max-w-lg flex-1 px-6 py-12">
        <h1 className="text-2xl font-semibold">Verify your email</h1>
        <div className="mt-8">
          <EmailCodeStep
            email={email}
            fullName={fullName}
            initialResendIn={resendAfter}
            submitLabel={isBusy ? "Submitting..." : "Verify & continue"}
            onVerified={continueAs}
            onChangeEmail={() => setStep("details")}
          />
        </div>
      </main>
    );
  }

  if (step === "password") {
    return (
      <main className="mx-auto w-full max-w-lg flex-1 px-6 py-12">
        <h1 className="text-2xl font-semibold">Create a password</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Your email is verified. Set a password so you can sign in later and track this
          application.
        </p>
        <form onSubmit={handlePasswordSubmit} className="mt-8 flex flex-col gap-5">
          <input type="hidden" autoComplete="username" value={email} readOnly />
          <label className="flex flex-col gap-1.5 text-sm">
            Password
            <input
              required
              autoFocus
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            Confirm password
            <input
              required
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
            />
          </label>
          {passwordError && <ErrorText>{passwordError}</ErrorText>}
          <button type="submit" disabled={isBusy} className={`${primaryButtonClass} py-3`}>
            {isBusy ? "Submitting..." : "Set password & submit application"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-6 py-12">
      <h1 className="text-2xl font-semibold">Apply for a role</h1>
      {profile ? (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Signed in as {profile.email} ·{" "}
          <Link href="/account" className="underline">
            My applications
          </Link>{" "}
          ·{" "}
          <button type="button" onClick={signOut} className="underline">
            Sign out
          </button>
        </p>
      ) : (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Applied before?{" "}
          <Link href="/login" className="underline">
            Sign in
          </Link>
        </p>
      )}
      <form onSubmit={handleDetailsSubmit} className="mt-8 flex flex-col gap-5">
        <label className="flex flex-col gap-1.5 text-sm">
          Role
          <select
            required
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className={inputClass}
          >
            {jobs.length === 0 && <option value="">Loading roles...</option>}
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title} {job.department ? `— ${job.department}` : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Full name
          <input
            required
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          Email
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            disabled={!!profile}
            onChange={(e) => setEmail(e.target.value)}
            className={`${inputClass} disabled:opacity-60`}
          />
          {!profile && (
            <span className="text-xs text-neutral-500">
              We&apos;ll email you a code to verify it.
            </span>
          )}
        </label>

        <div className="flex flex-col gap-1.5 text-sm">
          Resume (PDF or DOCX, max 5MB)
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
              isDragging
                ? "border-neutral-500 bg-neutral-50 dark:bg-neutral-900"
                : "border-neutral-300 dark:border-neutral-700"
            }`}
          >
            <input
              id="resume-input"
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            />
            <label
              htmlFor="resume-input"
              className="cursor-pointer text-neutral-600 dark:text-neutral-400"
            >
              {file ? file.name : "Drop a file here, or click to browse"}
            </label>
          </div>
          {fileError && <ErrorText>{fileError}</ErrorText>}
        </div>

        {error && <ErrorText>{error}</ErrorText>}

        <button
          type="submit"
          disabled={isBusy || !file || !jobId}
          className={`${primaryButtonClass} mt-2 py-3`}
        >
          {isBusy ? "Please wait..." : profile ? "Submit application" : "Apply"}
        </button>
      </form>
    </main>
  );
}
