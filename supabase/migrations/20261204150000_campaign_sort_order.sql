-- Manual ordering for public campaigns list and donation cause picker.
ALTER TABLE public.community_campaigns
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS community_campaigns_sort_order_idx
  ON public.community_campaigns (sort_order ASC, published_at DESC NULLS LAST);

-- Seed existing rows by published_at so current order is preserved until reordered.
WITH ranked AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (ORDER BY published_at DESC NULLS LAST, created_at DESC) - 1) * 10 AS next_order
  FROM public.community_campaigns
)
UPDATE public.community_campaigns c
SET sort_order = ranked.next_order
FROM ranked
WHERE c.id = ranked.id AND c.sort_order = 0;
