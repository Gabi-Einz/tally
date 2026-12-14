import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_LISTEN_MS, SILENCE_STOP_MS, startWebSpeech } from './webSpeech'

class FakeRecognition {
  static last: FakeRecognition
  lang = ''
  interimResults = false
  continuous = false
  maxAlternatives = 1
  onresult: ((event: unknown) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn(() => this.onend?.())

  constructor() {
    FakeRecognition.last = this
  }

  results(...list: [string, boolean][]) {
    this.onresult?.({
      resultIndex: 0,
      results: list.map(([transcript, isFinal]) => ({
        isFinal,
        0: { transcript },
      })),
    })
  }
}

describe('dictado con Chrome', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.assign(window, { webkitSpeechRecognition: FakeRecognition })
  })

  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(window, 'webkitSpeechRecognition')
  })

  it('sigue escuchando en las pausas cortas y corta tras 3 s de silencio', async () => {
    const interim = vi.fn()
    const session = startWebSpeech('es-AR', interim)
    const rec = FakeRecognition.last
    expect(rec.continuous).toBe(true)

    rec.results(['gasté 5000', true])
    vi.advanceTimersByTime(SILENCE_STOP_MS - 1)
    expect(rec.stop).not.toHaveBeenCalled()

    rec.results(['gasté 5000', true], [' en la SUBE', false])
    expect(interim).toHaveBeenLastCalledWith('gasté 5000 en la SUBE')
    rec.results(['gasté 5000', true], [' en la SUBE', true])
    vi.advanceTimersByTime(SILENCE_STOP_MS)
    expect(rec.stop).toHaveBeenCalledOnce()
    await expect(session.result).resolves.toBe('gasté 5000 en la SUBE')
  })

  it('corta a los 30 s aunque se siga hablando', async () => {
    const session = startWebSpeech('es-AR', () => {})
    const rec = FakeRecognition.last
    for (let t = 0; t < MAX_LISTEN_MS; t += 1000) {
      rec.results(['uno dos tres', true])
      vi.advanceTimersByTime(1000)
    }
    expect(rec.stop).toHaveBeenCalledOnce()
    await expect(session.result).resolves.toBe('uno dos tres')
  })

  it('no duplica el texto cuando Android repite lo ya dicho', async () => {
    const session = startWebSpeech('es-AR', () => {})
    const rec = FakeRecognition.last
    rec.results(['gasté 5000', true], ['Gasté 5000 en la SUBE', true])
    session.stop()
    await expect(session.result).resolves.toBe('Gasté 5000 en la SUBE')
  })
})
