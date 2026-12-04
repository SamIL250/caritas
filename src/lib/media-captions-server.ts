import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { mediaCaptionLookupKey } from "@/lib/media-captions";

function registerCaptionKey(map: Map<string, string>, key: string, caption: string) {
  const normalized = mediaCaptionLookupKey(key);
  if (!normalized) return;
  map.set(normalized, caption);
  map.set(key.trim(), caption);
}

/**
 * Captioned media only (skip empty captions) — still request-cached.
 * Avoids shipping the entire media library into every public page payload.
 */
export const loadAllMediaCaptions = cache(async (): Promise<Map<string, string>> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media")
    .select("url, storage_path, caption")
    .is("deleted_at", null)
    .not("caption", "is", null)
    .neq("caption", "");

  if (error) throw new Error(error.message);

  const map = new Map<string, string>();
  for (const row of data ?? []) {
    const caption = row.caption?.trim();
    if (!caption) continue;
    registerCaptionKey(map, row.url, caption);
    if (row.storage_path) registerCaptionKey(map, row.storage_path, caption);
  }
  return map;
});
