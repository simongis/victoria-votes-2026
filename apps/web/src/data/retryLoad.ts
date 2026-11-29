/**
 * Runs a load until it works, waiting 2, 4, 8 s and then 15 s between tries (VE-338). The district shapes are read once
 * per page; a single dropped request used to leave the map empty until the visitor reloaded, because nothing asked again.
 * The promise never rejects: it stays pending after a cancel, which is fine for an unmounted effect.
 */
const FIRST_MS = 2_000
const CAP_MS = 15_000

export function retryLoad<T>(load: () => Promise<T>, onError?: (e: unknown) => void): { promise: Promise<T>; cancel: () => void } {
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const promise = new Promise<T>((resolve) => {
    const attempt = (failures: number) => {
      if (cancelled) return
      load().then(resolve, (e: unknown) => {
        if (cancelled) return
        onError?.(e)
        timer = setTimeout(() => attempt(failures + 1), Math.min(CAP_MS, FIRST_MS * 2 ** failures))
      })
    }
    attempt(0)
  })
  return {
    promise,
    cancel: () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    },
  }
}
