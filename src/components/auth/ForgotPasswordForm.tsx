"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { publicOAuthOrigin } from "@/lib/public-site-origin";

export function ForgotPasswordForm({ linkError = false }: { linkError?: boolean }) {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(
    linkError ? "That reset link is invalid or expired. Request a new password reset email." : "",
  );
  const [sent, setSent] = useState(false);
  const supabase = createClient();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${publicOAuthOrigin()}/auth/callback?next=/reset-password`,
      });

      if (resetError) {
        setError(resetError.message);
      } else {
        setSent(true);
      }
    } catch (submitError: unknown) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "We could not send the password reset email. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
          Reset your password
        </h1>
        <p className="mt-2 text-[var(--color-text-muted)]">
          We&apos;ll email you a secure link to choose a new password.
        </p>
      </div>

      <Card className="border-stone-200/90 bg-white p-6 sm:p-8">
        {sent ? (
          <div className="space-y-4" role="status">
            <p className="text-sm leading-relaxed text-stone-600">
              If an account exists for <strong>{email.trim()}</strong>, a password reset email has
              been sent. Follow the link in that email to choose a new password.
            </p>
            <p className="text-xs text-stone-500">
              Check your spam folder if it doesn&apos;t arrive. You can request another email by
              submitting the form again.
            </p>
            <Button type="button" variant="secondary" className="w-full" onClick={() => setSent(false)}>
              Send another email
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label
                className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]"
                htmlFor="reset-email"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 my-auto text-[var(--color-text-muted)]"
                />
                <Input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  className="h-11 bg-stone-50/50 pl-10"
                />
              </div>
            </div>

            {error ? (
              <p className="rounded-md border border-red-100 bg-red-50 p-3 text-sm text-red-600" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="h-11 w-full font-semibold" disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {isLoading ? "Sending email..." : "Send reset link"}
            </Button>
          </form>
        )}
      </Card>

      <p className="mt-8 text-center text-xs text-[var(--color-text-muted)]">
        <Link
          href="/login"
          className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
