import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { retryLoad } from './retryLoad'

describe('retryLoad (VE-338)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('resolves at once when the first try works', async () => {
    const load = vi.fn().mockResolvedValue('ok')
    await expect(retryLoad(load).promise).resolves.toBe('ok')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('retries a failed load after 2 s, then 4 s, and resolves when one works', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('a')).mockRejectedValueOnce(new Error('b')).mockResolvedValue('ok')
    const { promise } = retryLoad(load)
    await vi.advanceTimersByTimeAsync(0)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1_999)
    expect(load).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(load).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(4_000)
    await expect(promise).resolves.toBe('ok')
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('caps the wait at 15 s', async () => {
    const load = vi.fn().mockRejectedValue(new Error('down'))
    const { cancel } = retryLoad(load)
    // 2 + 4 + 8 = 14 s for the first three waits, then every 15 s.
    await vi.advanceTimersByTimeAsync(14_000)
    expect(load).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(load).toHaveBeenCalledTimes(5)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(load).toHaveBeenCalledTimes(6)
    cancel()
  })

  it('reports each failure and stops retrying once cancelled', async () => {
    const load = vi.fn().mockRejectedValue(new Error('down'))
    const onError = vi.fn()
    const { cancel } = retryLoad(load, onError)
    await vi.advanceTimersByTimeAsync(0)
    expect(onError).toHaveBeenCalledTimes(1)
    cancel()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(load).toHaveBeenCalledTimes(1)
  })
})
