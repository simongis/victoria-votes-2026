// VE-353: a tab left open across a release keeps running its old code (data refreshes in place, code never does).
// Asset names carry the release tag and a hash (vite.config.ts), so the entry script's name in the site's own
// index.html says which version is live. Comparing it with the one this page loaded tells the visitor to reload.

const ENTRY_RE = /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["']|<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*\btype=["']module["']/i

function baseName(src: string): string | null {
  const name = src.split(/[?#]/)[0]?.split('/').pop()
  return name ? name : null
}

/** The entry script's file name in an index.html, or null when it has none (an error page, a wifi sign-in page). */
export function entryNameFromHtml(html: string): string | null {
  const m = ENTRY_RE.exec(html)
  const src = m?.[1] ?? m?.[2]
  return src ? baseName(src) : null
}

/** The entry script this page was loaded with. Not import.meta.url: that names whichever chunk holds this module. */
export function runningEntryName(doc: Document = document): string | null {
  const src = doc.querySelector('script[type="module"][src]')?.getAttribute('src')
  return src ? baseName(src) : null
}

/** Unknown on either side never prompts: a false "update" is worse than a late one. */
export function isNewVersion(running: string | null, live: string | null): boolean {
  return running !== null && live !== null && running !== live
}

/** Fetches the site's own index.html uncached. Silent on any error (offline, 404, blocked): null. */
export async function fetchLiveEntryName(url: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetcher(url, { cache: 'no-store' })
    if (!res.ok) return null
    return entryNameFromHtml(await res.text())
  } catch {
    return null
  }
}

export const VERSION_CHECK_MS = 5 * 60_000
