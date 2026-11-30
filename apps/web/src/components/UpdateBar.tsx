import { useEffect, useState } from 'react'
import { fetchLiveEntryName, isNewVersion, runningEntryName, VERSION_CHECK_MS } from '../data/versionCheck'
import '../styles/update.css'

/**
 * VE-353: tells a long-open tab a newer release is live. Never reloads by itself (a visitor may be mid-read).
 * `enabled` is false on the dev server and replay builds. `?versioncheck=1` forces it on so the Playwright spec can
 * exercise it on the dev server; it only turns the check on, it cannot change what is shown.
 */
export function UpdateBar({ enabled }: { enabled: boolean }) {
  const [stale, setStale] = useState(false)
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('versioncheck') === '1'
  const on = enabled || forced

  useEffect(() => {
    if (!on || stale) return
    const running = runningEntryName()
    if (running === null) return
    // BASE_URL ends in a slash, so this is the site's own index.html under its Pages path.
    const url = `${location.origin}${import.meta.env.BASE_URL}index.html`
    let alive = true
    const check = () => {
      if (document.visibilityState !== 'visible') return
      void fetchLiveEntryName(url).then((live) => {
        if (alive && isNewVersion(running, live)) setStale(true)
      })
    }
    const timer = window.setInterval(check, VERSION_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    check()
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [on, stale])

  if (!stale) return null
  return (
    <div className="update-bar" role="status" data-testid="update-bar">
      <span>Updated: reload for the latest version</span>
      <button type="button" className="update-bar__btn" onClick={() => location.reload()}>Reload</button>
    </div>
  )
}
