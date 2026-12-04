import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  mergeFooterSettings,
  parseFooterFromOptions,
  type FooterSettings,
} from "@/lib/footer-settings";
import { parseCookieSettings, type CookieConsentSettings } from "@/lib/cookie-consent";
import {
  parseTypographyFromOptions,
  TYPOGRAPHY_DEFAULTS,
  type TypographySettings,
} from "@/lib/typography-settings";

/** One site_settings round-trip per request (footer + typography share options). */
const getSiteSettingsOptions = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("site_settings").select("options").eq("id", 1).maybeSingle();
  return data?.options ?? null;
});

/** Footer merged with defaults, for the public site layout. */
export const getMergedFooterSettings = cache(async (): Promise<FooterSettings> => {
  const options = await getSiteSettingsOptions();
  if (!options) return mergeFooterSettings(undefined);
  return parseFooterFromOptions(options);
});

/** Font size controls merged with defaults, for the public site layout. */
export const getMergedTypographySettings = cache(async (): Promise<TypographySettings> => {
  const options = await getSiteSettingsOptions();
  if (!options) return { ...TYPOGRAPHY_DEFAULTS };
  return parseTypographyFromOptions(options);
});

/** Cookie consent settings for the public site banner. */
export const getCookieConsentSettings = cache(async (): Promise<CookieConsentSettings | null> => {
  const supabase = await createClient();
  const { data } = await (supabase as any)
    .from("cookie_consent_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  return data ? parseCookieSettings(data) : null;
});
