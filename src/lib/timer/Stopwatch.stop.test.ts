import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { TimerState } from '@/lib/enums'
import { Stopwatch } from './Stopwatch'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'Date', 'setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  vi.useRealTimers()
})

it.each([900, 950, 999])('stops at %i ms of a one-second limit exactly once', elapsed => {
  const onStop = vi.fn()
  const stopwatch = new Stopwatch({ timeLimitMs: 1000, onStop })
  try {
    stopwatch.start()
    vi.advanceTimersByTime(elapsed)
    stopwatch.stop()
    expect(stopwatch.getState()).toBe(TimerState.Paused)
    expect(stopwatch.getElapsedTime()).toBe(elapsed)
    expect(onStop).toHaveBeenCalledExactlyOnceWith(elapsed)
    stopwatch.stop()
    vi.advanceTimersByTime(2000)
    expect(onStop).toHaveBeenCalledTimes(1)
    expect(stopwatch.getElapsedTime()).toBe(elapsed)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    stopwatch.destroy()
  }
})

it('allows stopping a limit shorter than 100 ms', () => {
  const onStop = vi.fn()
  const stopwatch = new Stopwatch({ timeLimitMs: 50, onStop })
  try {
    stopwatch.start()
    vi.advanceTimersByTime(20)
    stopwatch.stop()
    expect(stopwatch.isRunning).toBe(false)
    expect(onStop).toHaveBeenCalledExactlyOnceWith(20)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    stopwatch.destroy()
  }
})

it('does not repeat natural completion when stop is called at the limit', () => {
  const onStop = vi.fn()
  const stopwatch = new Stopwatch({ timeLimitMs: 1000, onStop })
  try {
    stopwatch.start()
    vi.advanceTimersByTime(1000)
    stopwatch.stop()
    vi.advanceTimersByTime(1000)
    expect(stopwatch.getState()).toBe(TimerState.Completed)
    expect(onStop).toHaveBeenCalledExactlyOnceWith(1000)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    stopwatch.destroy()
  }
})
