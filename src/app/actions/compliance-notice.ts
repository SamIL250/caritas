"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { uploadToCloudinary } from "@/lib/cloudinary";
import {
  COMPLIANCE_NOTICE_DEFAULTS,
  parseComplianceLocaleImages,
  type ComplianceLocaleImage,
  type ComplianceNoticeSettings,
} from "@/lib/compliance-notice";
import type { Database, Json } from "@/types/database.types";

export type ComplianceNoticeUpdate = Omit<ComplianceNoticeSettings, "id">;

type ComplianceNoticeInsert = Database["public"]["Tables"]["compliance_notice_settings"]["Insert"];
type ComplianceNoticeUpdateRow = Database["public"]["Tables"]["compliance_notice_settings"]["Update"];

const MAX_COMPLIANCE_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_COMPLIANCE_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function uploadComplianceNoticeImage(
  formData: FormData,
): Promise<{ success: true; url: string } | { success: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "You need to be signed in to upload this image." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { success: false, error: profileError.message };
  }
  if (profile?.role !== "admin") {
    return { success: false, error: "Only administrators can upload the compliance banner." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, error: "Choose an image to upload." };
  }
  if (!ALLOWED_COMPLIANCE_IMAGE_TYPES.has(file.type)) {
    return { success: false, error: "Choose a JPG, PNG, WebP, or GIF image." };
  }
  if (file.size > MAX_COMPLIANCE_IMAGE_BYTES) {
    return { success: false, error: "The image must be 10 MB or smaller." };
  }

  try {
    const uploaded = await uploadToCloudinary(file, "caritas_compliance", "image");
    return { success: true, url: uploaded.url };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "The image could not be uploaded.",
    };
  }
}

function requiredText(value: string, fallback: string): string {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeLocaleImages(raw: ComplianceLocaleImage[]): ComplianceLocaleImage[] {
  return parseComplianceLocaleImages(raw).filter((item) => item.code !== "en");
}

export async function updateComplianceNoticeSettings(payload: ComplianceNoticeUpdate) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You need to be signed in to change this notice.", success: false as const };
  }

  const locale_images = sanitizeLocaleImages(payload.locale_images || []) as unknown as Json;
  const base: ComplianceNoticeUpdateRow = {
    enabled: payload.enabled === true,
    title: requiredText(payload.title, COMPLIANCE_NOTICE_DEFAULTS.title),
    image_url: requiredText(payload.image_url, COMPLIANCE_NOTICE_DEFAULTS.image_url),
    image_alt: requiredText(payload.image_alt, COMPLIANCE_NOTICE_DEFAULTS.image_alt),
    report_label: payload.report_label.trim(),
    contact_email: payload.contact_email.trim(),
    contact_phone: payload.contact_phone.trim(),
    info_label: payload.info_label.trim(),
    info_url: payload.info_url.trim(),
    updated_at: new Date().toISOString(),
    updated_by: user.id,
  };
  const next: ComplianceNoticeInsert = { ...base, locale_images };

  const { data: existing } = await supabase
    .from("compliance_notice_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  async function write(row: ComplianceNoticeInsert | ComplianceNoticeUpdateRow) {
    if (!existing) {
      return supabase.from("compliance_notice_settings").insert(row as ComplianceNoticeInsert);
    }
    return supabase
      .from("compliance_notice_settings")
      .update(row as ComplianceNoticeUpdateRow)
      .eq("id", existing.id);
  }

  let { error } = await write(next);
  if (error && /locale_images/i.test(error.message)) {
    ({ error } = await write(base));
    if (!error) {
      revalidatePath("/");
      revalidatePath("/dashboard/compliance");
      return {
        success: false as const,
        error:
          "Saved the main banner, but language posters need a database update. Run migration 20261204140000_compliance_locale_images.sql in Supabase, then save again.",
      };
    }
  }
  if (error) return { error: error.message, success: false as const };

  revalidatePath("/");
  revalidatePath("/dashboard/compliance");
  return { success: true as const };
}
