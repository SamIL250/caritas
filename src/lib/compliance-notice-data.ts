import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  COMPLIANCE_NOTICE_DEFAULTS,
  parseComplianceNoticeSettings,
  type ComplianceNoticeSettings,
} from "@/lib/compliance-notice";

/** Public homepage notice. A missing table still shows the poster. */
export const getComplianceNoticeSettings = cache(async (): Promise<ComplianceNoticeSettings> => {
  try {
    const supabase = await createClient();
    const withLocales = await supabase
      .from("compliance_notice_settings")
      .select(
        "id, enabled, title, image_url, image_alt, report_label, contact_email, contact_phone, info_label, info_url, locale_images",
      )
      .limit(1)
      .maybeSingle();

    if (!withLocales.error && withLocales.data) {
      return parseComplianceNoticeSettings(withLocales.data);
    }

    // Older DBs before locale_images migration.
    const legacy = await supabase
      .from("compliance_notice_settings")
      .select(
        "id, enabled, title, image_url, image_alt, report_label, contact_email, contact_phone, info_label, info_url",
      )
      .limit(1)
      .maybeSingle();

    if (legacy.error || !legacy.data) return { ...COMPLIANCE_NOTICE_DEFAULTS };
    return parseComplianceNoticeSettings(legacy.data);
  } catch {
    return { ...COMPLIANCE_NOTICE_DEFAULTS };
  }
});
