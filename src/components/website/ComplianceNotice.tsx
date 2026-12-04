"use client";

import { useEffect, useMemo, useState } from "react";
import {
  complianceFooterForLocale,
  compliancePosterOptions,
  type ComplianceNoticeSettings,
} from "@/lib/compliance-notice";
import "./compliance-notice.css";

type Props = {
  settings: ComplianceNoticeSettings;
  preview?: boolean;
};

function phoneHref(phone: string): string {
  const compact = phone.replace(/[^\d+]/g, "");
  return compact ? `tel:${compact}` : "";
}

export function ComplianceNotice({ settings, preview = false }: Props) {
  const [open, setOpen] = useState(true);
  const posters = useMemo(() => compliancePosterOptions(settings), [settings]);
  const [localeCode, setLocaleCode] = useState(posters[0]?.code || "en");

  useEffect(() => {
    if (!posters.some((p) => p.code === localeCode)) {
      setLocaleCode(posters[0]?.code || "en");
    }
  }, [posters, localeCode]);

  useEffect(() => {
    if (preview || !open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, preview]);

  const activePoster = posters.find((p) => p.code === localeCode) || posters[0];
  const footer = useMemo(
    () => complianceFooterForLocale(settings, localeCode),
    [settings, localeCode],
  );
  const email = footer.contact_email;
  const phone = footer.contact_phone;
  const reportLabel = footer.report_label.replace(/^You can\s+/i, "");
  const showFoot = Boolean(email || phone || reportLabel);
  const showSwitcher = posters.length > 1;

  return (
    <div
      className={`cr-notice${open ? " is-open" : ""}${preview ? " is-preview" : ""}`}
      role={open ? "dialog" : undefined}
      aria-modal={open && !preview ? true : undefined}
      aria-label={open ? settings.title : undefined}
    >
      <div
        className="cr-notice-scrim"
        onClick={() => setOpen(false)}
      />
      <aside className="cr-notice-sheet" data-lenis-prevent>
        <button type="button" className="cr-notice-tab" onClick={() => setOpen(true)}>
          {settings.title}
        </button>
        <div className="cr-notice-head">
          <p className="cr-notice-title">{settings.title}</p>
          <div className="cr-notice-head-actions">
            {showSwitcher ? (
              <label className="cr-notice-lang">
                <span className="sr-only">Banner language</span>
                <select
                  value={localeCode}
                  onChange={(event) => setLocaleCode(event.target.value)}
                  aria-label="Switch banner language"
                >
                  {posters.map((poster) => (
                    <option key={poster.code} value={poster.code}>
                      {poster.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              type="button"
              className="cr-notice-close"
              aria-label="Close notice"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
        </div>
        <div className="cr-notice-body">
          {activePoster ? (
            <img
              key={activePoster.code}
              className="cr-notice-image"
              src={activePoster.image_url}
              alt={activePoster.image_alt || settings.image_alt}
            />
          ) : null}
        </div>
        {showFoot ? (
          <div className="cr-notice-foot" key={`foot-${localeCode}`}>
            {reportLabel ? <p className="cr-notice-report">{reportLabel}</p> : null}
            <div className="cr-notice-contacts">
              {email ? <a href={`mailto:${email}`}>{email}</a> : null}
              {phone && phoneHref(phone) ? <a href={phoneHref(phone)}>{phone}</a> : null}
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
