"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);
  const supabase = createClient();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
      } else {
        setUpdated(true);
      }
    } catch (submitError: unknown) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "We could not update your password. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
          Choose a new password
        </h1>
        <p className="mt-2 text-[var(--color-text-muted)]">
          Enter and confirm the new password for your account.
        </p>
      </div>

      <Card className="border-stone-200/90 bg-white p-6 sm:p-8">
        {updated ? (
          <div className="space-y-4 text-center" role="status">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <p className="text-sm text-stone-600">
              Your password has been updated. You can continue to the dashboard.
            </p>
            <Button type="button" className="w-full" onClick={() => (window.location.href = "/dashboard")}>
              Continue to dashboard
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label
                className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]"
                htmlFor="new-password"
              >
                New password
              </label>
              <div className="relative">
                <KeyRound
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 my-auto text-[var(--color-text-muted)]"
                />
                <Input
                  id="new-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="h-11 bg-stone-50/50 pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[var(--color-text-muted)]"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-xs text-stone-500">Use at least 8 characters.</p>
            </div>

            <div className="space-y-2">
              <label
                className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]"
                htmlFor="confirm-password"
              >
                Confirm new password
              </label>
              <Input
                id="confirm-password"
                name="confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="h-11 bg-stone-50/50"
              />
            </div>

            {error ? (
              <p className="rounded-md border border-red-100 bg-red-50 p-3 text-sm text-red-600" role="alert">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="h-11 w-full font-semibold" disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {isLoading ? "Updating password..." : "Update password"}
            </Button>
          </form>
        )}
      </Card>

      {!updated ? (
        <p className="mt-8 text-center text-xs text-[var(--color-text-muted)]">
          <Link href="/login" className="font-semibold text-[var(--color-primary)] hover:underline">
            Back to sign in
          </Link>
        </p>
      ) : null}
    </div>
  );
}
