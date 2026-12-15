import { afterEach, expect, it, vi } from 'vitest'

import { TickScheduler } from './TickScheduler'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('waits for a frame when hidden and cancels pending frames and timeouts', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  const tick = vi.fn()
  const scheduler = new TickScheduler(tick)

  scheduler.schedule(Date.now() + 100)
  scheduler.cancel()
  expect(vi.getTimerCount()).toBe(0)

  scheduler.schedule(Date.now() + 100)
  vi.advanceTimersByTime(100)
  expect(tick).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(1)
  scheduler.cancel()
  expect(vi.getTimerCount()).toBe(0)
  vi.advanceTimersToNextFrame()
  expect(tick).not.toHaveBeenCalled()

  scheduler.schedule(Date.now() + 100)
  vi.advanceTimersByTime(100)
  vi.advanceTimersToNextFrame()
  expect(tick).toHaveBeenCalledTimes(1)
})
