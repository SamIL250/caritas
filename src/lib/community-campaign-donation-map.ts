/** Map a community_campaigns DB row into the shape DonationModal expects (legacy donation_campaign field names). */

export function normalizePresetAmounts(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [1000, 5000, 10000, 50000];
  const nums = raw.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n >= 100);
  return nums.length ? nums : [1000, 5000, 10000, 50000];
}

export function mapCommunityCampaignToModalRow(c: Record<string, unknown>): Record<string, unknown> {
  const galleryRaw = c.gallery_images;
  /** Only explicit gallery images — never fall back to featured_image_url. */
  const gallery_images =
    Array.isArray(galleryRaw) && galleryRaw.length > 0
      ? galleryRaw.filter(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof (item as { url?: unknown }).url === "string" &&
            String((item as { url: string }).url).trim().length > 0,
        )
      : [];

  const modalHtml =
    typeof c.donation_modal_description_html === "string" && c.donation_modal_description_html.trim()
      ? c.donation_modal_description_html
      : typeof c.body === "string"
        ? c.body
        : null;

  return {
    id: c.id,
    slug: typeof c.slug === "string" ? c.slug : "",
    name: c.title,
    description: typeof c.excerpt === "string" ? c.excerpt : "",
    description_html: modalHtml,
    gallery_images,
    fundraising_end_at: c.fundraising_end_at ?? null,
    preset_amounts: normalizePresetAmounts(c.preset_amounts),
    goal_amount: c.goal_amount ?? null,
    currency: typeof c.currency === "string" ? c.currency : "RWF",
    frequency_one_time: c.frequency_one_time !== false,
    frequency_weekly: Boolean(c.frequency_weekly),
    frequency_monthly: Boolean(c.frequency_monthly),
    frequency_every_n_months: c.frequency_every_n_months ?? null,
    frequency_every_n_years: c.frequency_every_n_years ?? null,
    recurring_commitment_months: c.recurring_commitment_months ?? null,
    sort_order: typeof c.sort_order === "number" ? c.sort_order : 0,
  };
}
