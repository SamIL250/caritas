export type DonationGivingSettings = {
  id: string | null;
  online_payments_enabled: boolean;
  title: string;
  message: string;
  contact_email: string;
  contact_phone: string;
  mtn_code: string;
};

export const DONATION_GIVING_DEFAULTS: DonationGivingSettings = {
  id: null,
  online_payments_enabled: false,
  title: "How to give",
  message: "",
  contact_email: "info@caritasrwanda.org",
  contact_phone: "(+250) 252 574 344",
  mtn_code: "",
};

function textOr(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

/** Keep the dial string as entered. Donors see this exact value. */
export function normalizeMtnCode(raw: string): string {
  return raw.trim();
}

export function parseDonationGivingSettings(row: unknown): DonationGivingSettings {
  if (!row || typeof row !== "object") return { ...DONATION_GIVING_DEFAULTS };
  const src = row as Record<string, unknown>;
  return {
    id: typeof src.id === "string" ? src.id : null,
    online_payments_enabled: src.online_payments_enabled === true,
    title: textOr(src.title, DONATION_GIVING_DEFAULTS.title),
    /** Allow empty message; strip legacy “online payments are not open” boilerplate. */
    message: (() => {
      const raw = typeof src.message === "string" ? src.message.trim() : "";
      if (!raw) return "";
      if (/online payments are not open/i.test(raw)) return "";
      return raw;
    })(),
    contact_email: typeof src.contact_email === "string" ? src.contact_email.trim() : "",
    contact_phone: typeof src.contact_phone === "string" ? src.contact_phone.trim() : "",
    mtn_code: typeof src.mtn_code === "string" ? normalizeMtnCode(src.mtn_code) : "",
  };
}
