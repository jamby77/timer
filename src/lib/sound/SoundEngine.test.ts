import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('SoundEngine initialization fallback', () => {
  it('returns false when Web Audio is unavailable', async () => {
    const { SoundEngine } = await import('./SoundEngine')
    const engine = SoundEngine.getInstance()
    expect(await engine.init()).toBe(false)
    expect(() => engine.playTone({ frequencyHz: 660, durationMs: 100 })).not.toThrow()
    expect(() => engine.playSampleCue('finish', 1)).not.toThrow()
  })

  it('returns false instead of rejecting when audio-context creation fails', async () => {
    vi.stubGlobal('window', {
      AudioContext: class {
        constructor() {
          throw new Error('Audio device unavailable')
        }
      },
    })
    const { SoundEngine } = await import('./SoundEngine')
    const engine = SoundEngine.getInstance()
    await expect(engine.init()).resolves.toBe(false)
    expect(() => engine.playTone({ frequencyHz: 660, durationMs: 100 })).not.toThrow()
    expect(() => engine.playSampleCue('finish', 1)).not.toThrow()
  })

  it('does not create an audio context from a playback request before initialization', async () => {
    vi.stubGlobal('window', {
      AudioContext: class {
        constructor() {
          throw new Error('Initialization required')
        }
      },
    })
    const { SoundEngine } = await import('./SoundEngine')
    const engine = SoundEngine.getInstance()
    expect(() => engine.playTone({ frequencyHz: 660, durationMs: 100 })).not.toThrow()
    expect(() => engine.playSampleCue('finish', 1)).not.toThrow()
  })
})

it.each(['loaded', 'stalled'])('bounds the first start wait for a %s sample import', async mode => {
  vi.useFakeTimers()
  const load = Promise.withResolvers<typeof import('./cue-samples.json')>()
  vi.doMock('./cue-samples.json', () => load.promise)
  vi.stubGlobal('window', {
    AudioContext: class {
      state = 'running'
      createGain() {
        return { gain: { setValueAtTime: vi.fn() }, connect: vi.fn() }
      }
      createOscillator() {
        return { connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      }
    },
  })
  try {
    const { SoundEngine } = await import('./SoundEngine')
    const engine = SoundEngine.getInstance()
    engine.setEnabled(true)
    const ready = vi.fn()
    const init = engine.init().then(ready)
    await vi.advanceTimersByTimeAsync(50)
    expect(ready).not.toHaveBeenCalled()
    if (mode === 'stalled') await vi.advanceTimersByTimeAsync(250)
    else load.resolve(await vi.importActual<typeof import('./cue-samples.json')>('./cue-samples.json'))
    await init
    expect(ready).toHaveBeenCalledWith(true)
    void engine.init().then(ready)
    await vi.advanceTimersByTimeAsync(0)
    expect(ready).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    load.resolve(await vi.importActual<typeof import('./cue-samples.json')>('./cue-samples.json'))
    vi.doUnmock('./cue-samples.json')
    vi.useRealTimers()
  }
})
