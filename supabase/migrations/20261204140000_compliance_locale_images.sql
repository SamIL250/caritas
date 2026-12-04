-- Multi-language posters for the homepage zero-tolerance notice.
-- locale_images is a JSON array of { code, label, image_url, image_alt? }.
-- The primary image_url remains the default (English) poster.

ALTER TABLE public.compliance_notice_settings
  ADD COLUMN IF NOT EXISTS locale_images jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.compliance_notice_settings.locale_images IS
  'Additional language posters: [{ code, label, image_url, image_alt? }, ...]';
