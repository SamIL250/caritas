"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { DonationGivingSettings } from "@/lib/donation-giving";
import {
  PAYMENT_METHOD_LABELS,
  REACH_METHOD_HINTS,
  REACH_METHOD_ORDER,
  type DonationReachMethod,
} from "@/lib/donation-payment-methods";
import { recordYesDonatedClick } from "@/app/actions/donations";
import "./donation-reach-out.css";

type DonatePath = "general" | "project";

type Props = {
  settings: DonationGivingSettings;
  causeName: string;
  donatePath?: DonatePath;
  communityCampaignId?: string | null;
  /** Public campaign page — “View full details” + return path to donate. */
  detailsHref?: string | null;
  onDone?: () => void;
  onOpenDonateAgain?: () => void;
  preview?: boolean;
};

function phoneHref(phone: string): string {
  const compact = phone.replace(/[^\d+]/g, "");
  return compact ? `tel:${compact}` : "";
}

/** Hide legacy “online payments are not open” boilerplate. */
function publicMessage(raw: string): string {
  const message = raw.trim();
  if (!message) return "";
  if (/online payments are not open/i.test(message)) return "";
  return message;
}

export function DonationReachOut({
  settings,
  causeName,
  donatePath = "general",
  communityCampaignId = null,
  detailsHref = null,
  onDone,
  preview = false,
}: Props) {
  const [method, setMethod] = useState<DonationReachMethod>("mtn_momo");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const code = settings.mtn_code.trim();
  const email = settings.contact_email.trim();
  const phone = settings.contact_phone.trim();
  const tel = phoneHref(phone);
  const message = useMemo(() => publicMessage(settings.message), [settings.message]);

  const showMomo = method === "mtn_momo";
  const showContacts = method === "card_contact" || method === "paypal";
  const yesDonatedEnabled = Boolean(method) && !saved && !preview;

  async function copyDial() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  async function handleYesDonated() {
    if (!yesDonatedEnabled || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await recordYesDonatedClick({
      paymentMethod: method,
      causeName,
      donatePath,
      communityCampaignId,
    });
    setSubmitting(false);
    if (result.success) {
      setSaved(true);
    } else {
      setError(result.error || "Could not save your confirmation. Please try again.");
    }
  }

  return (
    <section className={preview ? "cr-give cr-give--preview" : "cr-give"} aria-label="How to give">
      <p className="cr-give__cause">For {causeName}</p>
      <h2 className="cr-give__title">{settings.title}</h2>
      {message ? <p className="cr-give__message">{message}</p> : null}
      {detailsHref && !preview ? (
        <p className="cr-give__details-link">
          <Link href={detailsHref} onClick={() => onDone?.()}>
            View full campaign details
          </Link>
        </p>
      ) : null}

      <div className="cr-give__methods" role="radiogroup" aria-label="Payment method">
        {REACH_METHOD_ORDER.map((id) => {
          const selected = method === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`cr-give__method${selected ? " is-selected" : ""}`}
              onClick={() => {
                setMethod(id);
                setError(null);
              }}
            >
              <span className="cr-give__method-label">{PAYMENT_METHOD_LABELS[id]}</span>
              <span className="cr-give__method-hint">{REACH_METHOD_HINTS[id]}</span>
            </button>
          );
        })}
      </div>

      {showMomo || showContacts ? (
        <ul className="cr-give__list">
          {showMomo && code ? (
            <li className="cr-give__row">
              <p className="cr-give__label">MTN MoMo</p>
              <div className="cr-give__dial">
                <code>{code}</code>
                {preview ? null : (
                  <button type="button" className="cr-give__copy" onClick={copyDial}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                )}
              </div>
            </li>
          ) : null}

          {showMomo && !code ? (
            <li className="cr-give__row">
              <p className="cr-give__label">MTN MoMo</p>
              <span className="cr-give__value">Ask Caritas Rwanda for the merchant code.</span>
            </li>
          ) : null}

          {showContacts ? (
            <>
              {email ? (
                <li className="cr-give__row">
                  <p className="cr-give__label">Email</p>
                  <a className="cr-give__value" href={`mailto:${encodeURI(email)}`}>
                    {email}
                  </a>
                </li>
              ) : null}
              {phone ? (
                <li className="cr-give__row">
                  <p className="cr-give__label">Phone</p>
                  {tel ? (
                    <a className="cr-give__value" href={tel}>
                      {phone}
                    </a>
                  ) : (
                    <span className="cr-give__value">{phone}</span>
                  )}
                </li>
              ) : null}
            </>
          ) : null}
        </ul>
      ) : null}

      {error ? <p className="cr-give__error">{error}</p> : null}
      {saved ? (
        <p className="cr-give__saved">Thank you — your confirmation was saved.</p>
      ) : null}

      <div className="cr-give__actions">
        <button
          type="button"
          className="cr-give__yes"
          disabled={!yesDonatedEnabled || submitting}
          onClick={() => void handleYesDonated()}
          title="Confirm you completed or arranged this gift"
        >
          {submitting ? (
            <>
              <Loader2 className="cr-give__spin" size={16} aria-hidden />
              Saving…
            </>
          ) : saved ? (
            "Saved"
          ) : (
            "Yes, Donated"
          )}
        </button>
        {onDone ? (
          <button type="button" className="cr-give__done" onClick={onDone}>
            Close
          </button>
        ) : null}
      </div>
    </section>
  );
}
