"use client";

import React, { useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { MediaPicker } from "@/components/dashboard/MediaPicker";
import { ComplianceNotice } from "@/components/website/ComplianceNotice";
import { updateComplianceNoticeSettings } from "@/app/actions/compliance-notice";
import {
  COMPLIANCE_LOCALE_OPTIONS,
  type ComplianceLocaleImage,
  type ComplianceNoticeSettings,
} from "@/lib/compliance-notice";

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
      {children}
    </p>
  );
}

const fieldClass =
  "w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm focus:border-[#7A1515] focus:outline-none focus:ring-2 focus:ring-[#7A1515]/20";

const EXTRA_LOCALE_OPTIONS = COMPLIANCE_LOCALE_OPTIONS.filter((l) => l.code !== "en");

type ExtraLocaleCode = (typeof EXTRA_LOCALE_OPTIONS)[number]["code"];
type PickerTarget = "english" | "locale";

function asExtraLocaleCode(code: string): ExtraLocaleCode | null {
  return EXTRA_LOCALE_OPTIONS.some((l) => l.code === code) ? (code as ExtraLocaleCode) : null;
}

export function ComplianceNoticeForm({
  initial,
  canUpload,
}: {
  initial: ComplianceNoticeSettings;
  canUpload: boolean;
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [title, setTitle] = useState(initial.title);
  const [imageUrl, setImageUrl] = useState(initial.image_url);
  const [imageAlt, setImageAlt] = useState(initial.image_alt);
  const [reportLabel, setReportLabel] = useState(initial.report_label);
  const [contactEmail, setContactEmail] = useState(initial.contact_email);
  const [contactPhone, setContactPhone] = useState(initial.contact_phone);
  const [infoLabel, setInfoLabel] = useState(initial.info_label);
  const [infoUrl, setInfoUrl] = useState(initial.info_url);
  const [localeImages, setLocaleImages] = useState<ComplianceLocaleImage[]>(
    initial.locale_images.filter((l) => l.code !== "en"),
  );
  const [pendingLocaleCode, setPendingLocaleCode] = useState<ExtraLocaleCode>(
    EXTRA_LOCALE_OPTIONS.find((l) => !initial.locale_images.some((x) => x.code === l.code))?.code ||
      EXTRA_LOCALE_OPTIONS[0]?.code ||
      "fr",
  );
  const [saving, setSaving] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function applyPickedUrl(url: string, altText?: string | null) {
    if (pickerTarget === "english") {
      setImageUrl(url);
      if (altText?.trim()) setImageAlt(altText.trim());
      setNotice({ type: "ok", text: "English banner selected. Save to publish." });
      return;
    }

    if (pickerTarget !== "locale") return;

    const option = COMPLIANCE_LOCALE_OPTIONS.find((l) => l.code === pendingLocaleCode);
    if (!option || option.code === "en") {
      setNotice({ type: "err", text: "Choose French or Kinyarwanda for an extra banner." });
      return;
    }

    setLocaleImages((prev) => {
      const existing = prev.find((l) => l.code === option.code);
      const next = prev.filter((l) => l.code !== option.code);
      next.push({
        code: option.code,
        label: option.label,
        image_url: url,
        image_alt: altText?.trim() || existing?.image_alt || `${imageAlt} (${option.label})`,
        report_label: existing?.report_label || "",
        contact_email: existing?.contact_email || "",
        contact_phone: existing?.contact_phone || "",
      });
      return next;
    });
    setNotice({
      type: "ok",
      text: `${option.label} banner selected. Save to publish.`,
    });
    const remaining = EXTRA_LOCALE_OPTIONS.find(
      (l) => l.code !== option.code && !localeImages.some((x) => x.code === l.code),
    );
    if (remaining) setPendingLocaleCode(remaining.code);
  }

  function removeLocale(code: string) {
    setLocaleImages((prev) => prev.filter((l) => l.code !== code));
  }

  const draft: ComplianceNoticeSettings = {
    id: initial.id,
    enabled,
    title,
    image_url: imageUrl,
    image_alt: imageAlt,
    report_label: reportLabel,
    contact_email: contactEmail,
    contact_phone: contactPhone,
    info_label: infoLabel,
    info_url: infoUrl,
    locale_images: localeImages,
  };

  async function handleSave() {
    setSaving(true);
    setNotice(null);
    const result = await updateComplianceNoticeSettings({
      enabled,
      title,
      image_url: imageUrl,
      image_alt: imageAlt,
      report_label: reportLabel,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      info_label: infoLabel,
      info_url: infoUrl,
      locale_images: localeImages,
    });
    if (result.success) {
      setNotice({
        type: "ok",
        text: enabled
          ? "Saved. Visitors can switch banner languages next to the close icon."
          : "Saved. The homepage notice is hidden.",
      });
    } else {
      setNotice({ type: "err", text: result.error || "Could not save this notice." });
    }
    setSaving(false);
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,34rem)_minmax(18rem,24rem)]">
      <Card className="space-y-6 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-stone-800">Homepage notice</h3>
              <Badge variant={enabled ? "success" : "default"}>{enabled ? "Showing" : "Hidden"}</Badge>
            </div>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-stone-500">
              Visitors see this panel when they open the homepage. Choose language posters from the media library so
              the site switcher (beside the close icon) can swap English, French, or Kinyarwanda.
            </p>
          </div>
          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {enabled ? "Enabled" : "Disabled"}
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-4 w-4 rounded text-[#7A1515] focus:ring-[#7A1515]/30"
            />
          </label>
        </div>

        <div>
          <Label>Side tab and heading</Label>
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <Label>Default poster (English)</Label>
            {canUpload ? (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setPickerTarget("english")}
              >
                <ImagePlus className="mr-2 h-4 w-4" />
                Choose from media
              </Button>
            ) : null}
          </div>
          <input
            className={fieldClass}
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
          />
          <p className="mt-1 text-[11px] text-stone-400">
            {canUpload
              ? "Pick an image from the media library, or paste a URL. Save to publish."
              : "Only administrators can open the media library. You can still update the image URL."}
          </p>
          {imageUrl ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-stone-200 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="" className="max-h-40 w-full object-contain object-top" />
            </div>
          ) : null}
        </div>

        <div>
          <Label>Image description</Label>
          <textarea
            className={`${fieldClass} min-h-20`}
            value={imageAlt}
            onChange={(event) => setImageAlt(event.target.value)}
          />
        </div>

        <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-stone-800">Language posters</p>
              <p className="mt-1 text-xs text-stone-500">
                Optional. Choose French or Kinyarwanda versions from the media library. The website shows a language
                switcher next to close when more than one poster exists.
              </p>
            </div>
          </div>

          {localeImages.length > 0 ? (
            <ul className="mb-4 space-y-4">
              {localeImages.map((locale) => (
                <li
                  key={locale.code}
                  className="space-y-3 rounded-lg border border-stone-200 bg-white p-3"
                >
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={locale.image_url}
                      alt=""
                      className="h-14 w-10 shrink-0 rounded object-cover object-top"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-stone-800">{locale.label}</p>
                      <p className="text-[11px] text-stone-400">
                        Leave footer fields empty to use the default English contacts below.
                      </p>
                    </div>
                    {canUpload ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={saving}
                        onClick={() => {
                          const code = asExtraLocaleCode(locale.code);
                          if (!code) return;
                          setPendingLocaleCode(code);
                          setPickerTarget("locale");
                        }}
                      >
                        Replace
                      </Button>
                    ) : null}
                    <button
                      type="button"
                      className="rounded-md p-2 text-stone-400 hover:bg-stone-100 hover:text-red-600"
                      onClick={() => removeLocale(locale.code)}
                      aria-label={`Remove ${locale.label} banner`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div>
                    <Label>Report line ({locale.label})</Label>
                    <input
                      className={fieldClass}
                      value={locale.report_label || ""}
                      placeholder={reportLabel || "Use default"}
                      onChange={(event) =>
                        setLocaleImages((prev) =>
                          prev.map((row) =>
                            row.code === locale.code
                              ? { ...row, report_label: event.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Email ({locale.label})</Label>
                      <input
                        className={fieldClass}
                        value={locale.contact_email || ""}
                        placeholder={contactEmail || "Use default"}
                        onChange={(event) =>
                          setLocaleImages((prev) =>
                            prev.map((row) =>
                              row.code === locale.code
                                ? { ...row, contact_email: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </div>
                    <div>
                      <Label>Phone ({locale.label})</Label>
                      <input
                        className={fieldClass}
                        value={locale.contact_phone || ""}
                        placeholder={contactPhone || "Use default"}
                        onChange={(event) =>
                          setLocaleImages((prev) =>
                            prev.map((row) =>
                              row.code === locale.code
                                ? { ...row, contact_phone: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-4 text-xs text-stone-500">No extra language posters yet.</p>
          )}

          {canUpload ? (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[9rem]">
                <Label>Language</Label>
                <select
                  className={fieldClass}
                  value={pendingLocaleCode}
                  onChange={(event) => {
                    const code = asExtraLocaleCode(event.target.value);
                    if (code) setPendingLocaleCode(code);
                  }}
                  disabled={saving}
                >
                  {EXTRA_LOCALE_OPTIONS.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                      {localeImages.some((l) => l.code === option.code) ? " (replace)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setPickerTarget("locale")}
              >
                <ImagePlus className="mr-2 h-4 w-4" />
                Choose language banner
              </Button>
            </div>
          ) : (
            <p className="text-[11px] text-stone-400">Only administrators can choose language banners.</p>
          )}
        </div>

        <div>
          <Label>Report line</Label>
          <input
            className={fieldClass}
            value={reportLabel}
            onChange={(event) => setReportLabel(event.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label>Email</Label>
            <input
              className={fieldClass}
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
            />
          </div>
          <div>
            <Label>Phone</Label>
            <input
              className={fieldClass}
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label>More information label</Label>
            <input className={fieldClass} value={infoLabel} onChange={(event) => setInfoLabel(event.target.value)} />
          </div>
          <div>
            <Label>More information link</Label>
            <input className={fieldClass} value={infoUrl} onChange={(event) => setInfoUrl(event.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
          {notice ? (
            <p className={`text-sm ${notice.type === "ok" ? "text-green-700" : "text-red-600"}`}>
              {notice.text}
            </p>
          ) : null}
        </div>
      </Card>

      <div>
        <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-stone-400">Preview</p>
        <ComplianceNotice settings={draft} preview />
      </div>

      {pickerTarget ? (
        <MediaPicker
          isOpen
          onClose={() => setPickerTarget(null)}
          onSelect={(media) => {
            const item = Array.isArray(media) ? media[0] : media;
            if (item?.url) applyPickedUrl(item.url, item.alt_text || item.caption);
            setPickerTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
