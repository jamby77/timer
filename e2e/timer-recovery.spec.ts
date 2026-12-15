import { expect, test } from 'playwright/test'

test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true })

for (const type of ['COUNTDOWN', 'STOPWATCH', 'INTERVAL', 'WORKREST', 'COMPLEX']) {
  test(`${type} resumes its saved position and discards on request`, async ({ page }) => {
    await page.addInitScript((type) => {
      const config = {
        id: 'recovery',
        name: 'Strength',
        type,
        duration: 45,
        timeLimit: 45,
        intervals: 3,
        workDuration: 45,
        restDuration: 25,
        maxRounds: 3,
        maxWorkTime: 45,
        restMode: 'fixed',
        fixedRestDuration: 25,
      }
      const timer =
        type === 'COMPLEX'
          ? {
              id: 'recovery',
              name: 'Circuit',
              type,
              overallTimeLimit: 120,
              phases: ['COUNTDOWN', 'INTERVAL'].map((kind, order) => ({
                id: String(order),
                name: order ? 'Strength' : 'Warmup',
                type: kind,
                order,
                config: { ...config, type: kind },
              })),
            }
          : config
      localStorage.setItem('timer_recovery', JSON.stringify(timer))
    }, type)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const header = page.locator('[data-slot=card-header]')
    const digits = page.locator('[data-slot=card-content]')
    await page.goto('/?id=recovery')
    const interval = type === 'INTERVAL' || type === 'COMPLEX'
    if (type === 'COMPLEX') await button('Go to next phase').tap()
    await button(
      interval ? 'Start intervals' : type === 'WORKREST' ? 'Start work' : 'Start timer'
    ).tap()
    if (interval) {
      for (let i = 0; i < 3; i++) await button('Skip current interval').tap()
      await expect(header).toContainText('2 of 3 rounds')
    } else if (type === 'WORKREST') {
      await expect(digits).not.toHaveText('00:00.00')
      await button('Finish work / Start rest').tap()
      await button('Skip rest').tap()
      await expect(header).toContainText('Work · Round 2 of 3')
      await expect(digits).toContainText('00:01')
      await button('Finish work / Start rest').tap()
      await expect(header).toContainText('Rest · Round 2 of 3')
    }
    const seconds = type === 'STOPWATCH' ? '00:01' : type === 'COUNTDOWN' ? '00:43' : '00:23'
    await expect(digits).toContainText(seconds)
    if (type !== 'WORKREST') await button(interval ? 'Pause intervals' : 'Pause timer').tap()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Resume timer?' })).toBeVisible()
    await page.reload()
    await button('Resume').tap()
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'running')
    await expect(digits).toContainText(seconds)
    if (interval) {
      await expect(header).toContainText('Rest')
      await expect(header).toContainText('2 of 3 rounds')
    }
    if (type === 'COMPLEX') {
      await expect(header).toContainText('Phase 2/2')
      await expect(header.getByLabel('Overall timer time')).not.toContainText('00:00 /')
    }
    if (type === 'WORKREST') await expect(header).toContainText('Rest · Round 2 of 3')
    await page.reload()
    await button('Discard').tap()
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'idle')
    await page.reload()
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'idle')
    if (type === 'COMPLEX') await expect(header).toContainText('Phase 1/2')
  })
}

test('pre-start resumes from the interrupted countdown and completion clears recovery', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'timer_prep',
      JSON.stringify({
        id: 'prep',
        type: 'COUNTDOWN',
        name: 'Ready',
        duration: 1,
        countdownBeforeStart: 5,
      })
    )
  )
  await page.goto('/?id=prep')
  await page.getByRole('button', { name: 'Start timer', exact: true }).tap()
  const digits = page.locator('[data-slot=card-content]')
  await expect(digits).toHaveText('3')
  await page.reload()
  await page.getByRole('button', { name: 'Resume', exact: true }).tap()
  await expect(page.getByText('Get ready', { exact: true })).toBeVisible()
  await expect(digits).toHaveText('3')
  await expect(page.getByText('Complete', { exact: true })).toBeVisible({ timeout: 6000 })
  await page.reload()
  await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'idle')
})

for (const type of ['COUNTDOWN', 'STOPWATCH', 'COMPLEX']) {
  test(type + ' recovers time elapsed since the last display update', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
    await page.addInitScript(type => {
      const phase = { id: 'work', name: 'Work', type: 'COUNTDOWN', duration: 20 }
      const config = type === 'COMPLEX'
        ? { type, overallTimeLimit: 60, phases: [{ ...phase, config: phase, order: 0 }] }
        : { ...phase, type, timeLimit: 20 }
      localStorage.setItem('timer_live', JSON.stringify({ ...config, id: 'live', name: 'Timing' }))
    }, type)
    await page.goto('/?id=live')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Start timer').tap()
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'running')
    await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + 7500)
    await page.reload()
    const seconds = type === 'STOPWATCH' ? '00:07' : '00:12'
    await expect(page.getByRole('region', { name: 'Resume timer?' })).toContainText(seconds, { timeout: 1500 })
    await page.clock.runFor(5000)
    await button('Resume').tap()
    await page.clock.runFor(150)
    await expect(page.locator('[data-slot=card-content]')).toContainText(seconds)
    if (type === 'COMPLEX') await expect(page.getByLabel('Overall timer time')).toContainText('00:07 /')
  })
}

for (const scenario of ['running', 'paused', 'expired']) {
  test('pre-start countdown recovery between frames: ' + scenario, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
    await page.addInitScript(() => localStorage.setItem('timer_ready', JSON.stringify({
      id: 'ready', type: 'COUNTDOWN', name: 'Warmup', duration: 20, countdownBeforeStart: 5,
    })))
    await page.goto('/?id=ready')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const ready = page.getByText('Get ready', { exact: true })
    await button('Start timer').tap()
    await expect(ready).toBeVisible()
    const started = await page.evaluate(() => Date.now())
    await page.clock.setSystemTime(started + (scenario === 'expired' ? 6000 : 3200))
    if (scenario === 'paused') {
      await button('Pause timer').tap()
      await page.clock.setSystemTime(started + 12000)
    }
    await page.reload()
    await page.clock.runFor(5000)
    await button('Resume').tap()
    if (scenario !== 'expired') {
      await expect(page.locator('[data-slot=card-content]')).toHaveText('2', { timeout: 1500 })
      await page.clock.runFor(1750)
      await expect(ready).toBeVisible()
    }
    await page.clock.runFor(150)
    await expect(ready).toBeHidden({ timeout: 1500 })
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'running')
  })
}

for (const scenario of ['later work', 'later rest', 'paused', 'finished']) {
  test('Interval reload after delayed frames: ' + scenario, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
    await page.addInitScript(() => localStorage.setItem('timer_gap', JSON.stringify({
      id: 'gap', type: 'INTERVAL', name: 'Intervals', workDuration: 5, restDuration: 3,
      intervals: 3, skipLastRest: true,
    })))
    await page.goto('/?id=gap')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Start intervals').tap()
    await expect(page.locator('[data-timer-state]')).toHaveAttribute('data-timer-state', 'running')
    const start = await page.evaluate(() => Date.now())
    const gap = scenario === 'finished' ? 22000 : scenario === 'later rest' ? 14000 : 9500
    await page.clock.setSystemTime(start + gap)
    if (scenario === 'paused') {
      await button('Pause intervals').tap()
      await page.clock.setSystemTime(start + gap + 10000)
    }
    await page.reload()
    const prompt = page.getByRole('region', { name: 'Resume timer?' })
    const expected = scenario === 'finished' ? 'Round 3 · 00:00' : scenario === 'later rest' ? 'Round 2 · 00:02' : 'Round 2 · 00:03'
    await expect(prompt).toContainText(expected, { timeout: 1500 })
    await page.clock.runFor(5000)
    await button('Resume').tap()
    await page.clock.runFor(150)
    const header = page.locator('[data-slot=card-header]')
    if (scenario === 'finished') {
      await expect(header).toContainText('Complete')
    } else {
      await expect(header).toContainText('2 of 3 rounds')
      await expect(header).toContainText(scenario === 'later rest' ? 'Rest' : 'Work')
      await button('Stop intervals').tap()
      await page.getByRole('button', { name: 'End', exact: true }).tap()
    }
    await button('Expand lap history').tap()
    const earlierLaps = scenario === 'finished' ? 2 : 1
    await expect(page.getByText(/^Lap \d+$/)).toHaveCount(earlierLaps)
    await expect(page.getByText('Lap 1', { exact: true }).locator('..')).toContainText('00:05.00')
  })
}

for (const [scenario, gap, round, time, status] of [
  ['fixed rest', 8500, 2, '00:01', 'Rest · Round 2 of 3'],
  ['ratio rest', 10700, 2, '00:01', 'Work · Round 2 of 3'],
  ['manual rounds', 15000, 2, '00:00', 'Ready for next round'],
  ['finished', 18000, 3, '00:00', 'Complete'],
  ['from rest', 8500, 2, '00:01', 'Rest · Round 2 of 3'],
  ['paused work', 15000, 1, '00:01', 'Work · Round 1 of 3'],
] as const) {
  test('Work/Rest reload between frames: ' + scenario, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
    await page.addInitScript(scenario => localStorage.setItem('timer_rounds', JSON.stringify({
      id: 'rounds', name: 'Rounds', type: 'WORKREST', maxRounds: 3, maxWorkTime: 3,
      autoContinue: scenario !== 'manual rounds',
      ...(scenario === 'ratio rest' ? { restMode: 'ratio', ratio: 2 } : { restMode: 'fixed', fixedRestDuration: 2 }),
    })), scenario)
    await page.goto('/?id=rounds')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Start work').tap()
    const start = await page.evaluate(() => Date.now())
    if (scenario === 'from rest') await page.clock.runFor(3200)
    if (scenario === 'paused work') {
      await page.clock.runFor(1100)
      await button('Pause work').tap()
    }
    await page.clock.setSystemTime(start + gap)
    await page.reload()
    await expect(page.getByRole('region', { name: 'Resume timer?' })).toContainText(
      'Round ' + round + ' · ' + time, { timeout: 1500 }
    )
    await page.clock.runFor(5000)
    await button('Resume').tap()
    await page.clock.runFor(150)
    await expect(page.locator('[data-slot=card-header]')).toContainText(status)
    if (scenario === 'finished') {
      await button('Expand lap history').tap()
      await expect(page.getByText(/^Lap \d+$/)).toHaveCount(2)
    }
  })
}

test('reloading after the last Work/Rest round carries excess time into the next phase', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
  await page.addInitScript(() => {
    const configs = [
      { type: 'WORKREST', maxRounds: 2, maxWorkTime: 3, autoContinue: true, restMode: 'fixed', fixedRestDuration: 2 },
      { type: 'COUNTDOWN', duration: 10 },
    ]
    localStorage.setItem('timer_nested', JSON.stringify({
      id: 'nested', name: 'Nested', type: 'COMPLEX', autoAdvance: true,
      phases: configs.map((config, order) => ({
        id: String(order), name: config.type, order, type: config.type,
        config: { ...config, id: String(order), name: config.type },
      })),
    }))
  })
  await page.goto('/?id=nested')
  await page.getByRole('button', { name: 'Start work', exact: true }).tap()
  const start = await page.evaluate(() => Date.now())
  await page.clock.setSystemTime(start + 12500)
  await page.reload()
  await page.getByRole('button', { name: 'Resume', exact: true }).tap()
  await page.clock.runFor(200)
  await expect(page.locator('[data-slot=card-header]')).toContainText('Phase 2/2')
  await expect(page.locator('[data-slot=card-content]')).toContainText('00:07')
})

test('opening the same preset in another tab preserves recovery', async ({ page, context }) => {
  const openPreset = async (tab: typeof page) => {
    await tab.goto('/configure?tab=presets')
    await tab.getByRole('group', { name: 'Tabata', exact: true })
      .getByRole('button', { name: 'Start', exact: true }).tap()
    await expect(tab.getByRole('button', { name: 'Start intervals', exact: true })).toBeVisible()
  }
  await openPreset(page)
  await page.getByRole('button', { name: 'Start intervals', exact: true }).tap()
  await expect(page.getByText('Get ready', { exact: true })).toBeVisible()
  await openPreset(await context.newPage())
  await page.reload()
  await page.getByRole('button', { name: 'Resume', exact: true }).tap({ timeout: 3000 })
  await expect(page.getByText('Get ready', { exact: true })).toBeVisible()
})
