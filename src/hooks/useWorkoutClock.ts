import { useInitialProgress, useSaveProgress } from '@/contexts/TimerRecovery'
import { useCallback, useEffect, useRef, useState } from 'react'

export function useWorkoutClock(limitSeconds?: number) {
  const enabled = Boolean(limitSeconds && limitSeconds > 0)
  const saved = useInitialProgress('clock')
  const clock = useRef({ elapsed: saved?.elapsed ?? 0, startedAt: null as number | null })
  const [elapsedMs, setElapsedMs] = useState(saved?.elapsed ?? 0)
  const [acknowledged, setAcknowledged] = useState(saved?.acknowledged ?? false)

  const readElapsed = useCallback((at = Date.now()) => {
    const { elapsed, startedAt } = clock.current
    return elapsed + (startedAt === null ? 0 : Math.max(0, at - startedAt))
  }, [])

  useSaveProgress('clock', () => enabled ? { elapsed: readElapsed(), acknowledged } : undefined)

  const [startedAt, setStartedAt] = useState<number | null>(null)

  const setRunning = useCallback(
    (running: boolean, at = Date.now()) => {
      if (!enabled) return
      if (running && clock.current.startedAt === null) {
        clock.current.startedAt = at
        setStartedAt(at)
        setElapsedMs(readElapsed())
      } else if (!running && clock.current.startedAt !== null) {
        clock.current.elapsed = readElapsed(at)
        clock.current.startedAt = null
        setStartedAt(null)
        setElapsedMs(clock.current.elapsed)
      }
    },
    [enabled, readElapsed]
  )

  useEffect(() => {
    if (!enabled || startedAt === null) return
    let timeout: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timeout)
      const elapsed = readElapsed()
      setElapsedMs(elapsed)
      if (!document.hidden) timeout = setTimeout(refresh, 1000 - (elapsed % 1000))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, startedAt, readElapsed])

  const acknowledge = useCallback(() => setAcknowledged(true), [])
  const finish = useCallback(() => {
    setRunning(false)
    acknowledge()
  }, [setRunning, acknowledge])
  const reset = useCallback(() => {
    setStartedAt(null)
    clock.current = { elapsed: 0, startedAt: null }
    setElapsedMs(0)
    setAcknowledged(false)
  }, [])

  return {
    elapsedMs,
    promptOpen: enabled && elapsedMs >= limitSeconds! * 1000 && !acknowledged,
    setRunning,
    acknowledge,
    finish,
    reset,
  }
}
