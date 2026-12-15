export class TickScheduler {
  private timeout?: ReturnType<typeof setTimeout>
  private frame?: number

  constructor(private readonly tick: () => void) {}

  get active() {
    return this.timeout !== undefined
  }

  schedule(deadline: number) {
    this.cancel()
    const delay = Math.max(0, Math.min(100, deadline - Date.now()))
    this.timeout = setTimeout(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.frame = requestAnimationFrame(this.tick)
      } else {
        this.tick()
      }
    }, delay)
  }

  cancel() {
    if (this.timeout !== undefined) clearTimeout(this.timeout)
    if (this.frame !== undefined) cancelAnimationFrame(this.frame)
    this.timeout = undefined
    this.frame = undefined
  }
}
