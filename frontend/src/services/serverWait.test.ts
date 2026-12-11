import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isWaitingForServer, SLOW_AFTER_MS, subscribeToServerWait, trackServerWait } from './serverWait'

/** Una promesa que se resuelve cuando la prueba quiera. */
function pending() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

describe('serverWait', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('una respuesta rápida no muestra el aviso', async () => {
    const request = pending()
    const tracked = trackServerWait(request.promise)
    vi.advanceTimersByTime(SLOW_AFTER_MS - 1)
    request.resolve()
    await tracked
    vi.advanceTimersByTime(SLOW_AFTER_MS)

    expect(isWaitingForServer()).toBe(false)
  })

  it('una respuesta lenta muestra el aviso hasta que llega', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeToServerWait(listener)
    const request = pending()
    const tracked = trackServerWait(request.promise)

    vi.advanceTimersByTime(SLOW_AFTER_MS)
    expect(isWaitingForServer()).toBe(true)

    request.resolve()
    await tracked
    expect(isWaitingForServer()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it('con dos peticiones lentas, el aviso sigue hasta que termina la última', async () => {
    const first = pending()
    const second = pending()
    const trackedFirst = trackServerWait(first.promise)
    const trackedSecond = trackServerWait(second.promise)
    vi.advanceTimersByTime(SLOW_AFTER_MS)

    first.resolve()
    await trackedFirst
    expect(isWaitingForServer()).toBe(true)

    second.resolve()
    await trackedSecond
    expect(isWaitingForServer()).toBe(false)
  })

  it('una petición lenta que falla también quita el aviso', async () => {
    let fail!: (error: Error) => void
    const tracked = trackServerWait(new Promise<void>((_, reject) => (fail = reject)))
    vi.advanceTimersByTime(SLOW_AFTER_MS)
    expect(isWaitingForServer()).toBe(true)

    fail(new Error('sin red'))
    await expect(tracked).rejects.toThrow('sin red')
    expect(isWaitingForServer()).toBe(false)
  })
})
