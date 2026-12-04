export type ComplianceLocaleImage = {
  code: string;
  label: string;
  image_url: string;
  image_alt: string;
  /** Optional per-language footer; empty → fall back to site defaults. */
  report_label?: string;
  contact_email?: string;
  contact_phone?: string;
};

export type ComplianceNoticeSettings = {
  id: string | null;
  enabled: boolean;
  title: string;
  image_url: string;
  image_alt: string;
  report_label: string;
  contact_email: string;
  contact_phone: string;
  info_label: string;
  info_url: string;
  /** Extra language posters (EN default lives in image_url). */
  locale_images: ComplianceLocaleImage[];
};

export const COMPLIANCE_LOCALE_OPTIONS = [
  { code: "en", label: "English" },
  { code: "fr", label: "French" },
  { code: "rw", label: "Kinyarwanda" },
] as const;

export const COMPLIANCE_NOTICE_DEFAULTS: ComplianceNoticeSettings = {
  id: null,
  enabled: true,
  title: "Zero tolerance",
  image_url: "/img/compliance-zero-tolerance.webp",
  image_alt:
    "Caritas Rwanda zero tolerance against sexual exploitation and abuse, fraud, abuse of authority, corruption, misuse of assets, and harassment.",
  report_label: "Report your concerns directly through",
  contact_email: "inspector@caritasrwanda.org",
  contact_phone: "+250 793 455 552",
  info_label: "Need more information",
  info_url: "https://caritasrwanda.org/home/policies/",
  locale_images: [],
};

function textOr(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function optionalText(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  return raw.trim();
}

function normalizeLocaleCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 16);
}

export function parseComplianceLocaleImages(raw: unknown): ComplianceLocaleImage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ComplianceLocaleImage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const code = normalizeLocaleCode(row.code);
    const image_url = typeof row.image_url === "string" ? row.image_url.trim() : "";
    if (!code || !image_url || seen.has(code)) continue;
    seen.add(code);
    const known = COMPLIANCE_LOCALE_OPTIONS.find((l) => l.code === code);
    out.push({
      code,
      label:
        typeof row.label === "string" && row.label.trim()
          ? row.label.trim()
          : known?.label || code.toUpperCase(),
      image_url,
      image_alt: typeof row.image_alt === "string" ? row.image_alt.trim() : "",
      report_label: typeof row.report_label === "string" ? row.report_label.trim() : "",
      contact_email: typeof row.contact_email === "string" ? row.contact_email.trim() : "",
      contact_phone: typeof row.contact_phone === "string" ? row.contact_phone.trim() : "",
    });
  }
  return out;
}

/** Default EN poster plus any extra locale uploads, deduped by code. */
export function compliancePosterOptions(
  settings: ComplianceNoticeSettings,
): ComplianceLocaleImage[] {
  const options: ComplianceLocaleImage[] = [
    {
      code: "en",
      label: "English",
      image_url: settings.image_url,
      image_alt: settings.image_alt,
      report_label: settings.report_label,
      contact_email: settings.contact_email,
      contact_phone: settings.contact_phone,
    },
  ];
  for (const locale of settings.locale_images) {
    if (locale.code === "en") {
      options[0] = {
        ...options[0],
        image_url: locale.image_url || options[0].image_url,
        image_alt: locale.image_alt || options[0].image_alt,
        label: locale.label || options[0].label,
        report_label: locale.report_label || options[0].report_label,
        contact_email: locale.contact_email || options[0].contact_email,
        contact_phone: locale.contact_phone || options[0].contact_phone,
      };
      continue;
    }
    options.push(locale);
  }
  return options;
}

/** Resolve sidebar footer copy for the active language (falls back to defaults). */
export function complianceFooterForLocale(
  settings: ComplianceNoticeSettings,
  localeCode: string,
): { report_label: string; contact_email: string; contact_phone: string } {
  const posters = compliancePosterOptions(settings);
  const active = posters.find((p) => p.code === localeCode) || posters[0];
  return {
    report_label: (active?.report_label || settings.report_label || "").trim(),
    contact_email: (active?.contact_email || settings.contact_email || "").trim(),
    contact_phone: (active?.contact_phone || settings.contact_phone || "").trim(),
  };
}

export function parseComplianceNoticeSettings(row: unknown): ComplianceNoticeSettings {
  if (!row || typeof row !== "object") return { ...COMPLIANCE_NOTICE_DEFAULTS };
  const src = row as Record<string, unknown>;
  return {
    id: typeof src.id === "string" ? src.id : null,
    enabled: src.enabled !== false,
    title: textOr(src.title, COMPLIANCE_NOTICE_DEFAULTS.title),
    image_url: textOr(src.image_url, COMPLIANCE_NOTICE_DEFAULTS.image_url),
    image_alt: textOr(src.image_alt, COMPLIANCE_NOTICE_DEFAULTS.image_alt),
    report_label: optionalText(src.report_label, COMPLIANCE_NOTICE_DEFAULTS.report_label),
    contact_email: optionalText(src.contact_email, COMPLIANCE_NOTICE_DEFAULTS.contact_email),
    contact_phone: optionalText(src.contact_phone, COMPLIANCE_NOTICE_DEFAULTS.contact_phone),
    info_label: optionalText(src.info_label, COMPLIANCE_NOTICE_DEFAULTS.info_label),
    info_url: optionalText(src.info_url, COMPLIANCE_NOTICE_DEFAULTS.info_url),
    locale_images: parseComplianceLocaleImages(src.locale_images),
  };
}
