export type VoiceErrorCode =
  | 'unsupported'
  | 'not-allowed'
  | 'no-speech'
  | 'network'
  | 'aborted'
  | 'unknown'

export class VoiceError extends Error {
  readonly code: VoiceErrorCode

  constructor(code: VoiceErrorCode) {
    super(code)
    this.code = code
  }
}

export interface VoiceSession {
  result: Promise<string>
  stop: () => void
  abort: () => void
}

interface RecognitionAlternative {
  transcript: string
}

interface RecognitionResult {
  isFinal: boolean
  0: RecognitionAlternative
}

interface RecognitionEvent {
  resultIndex: number
  results: ArrayLike<RecognitionResult>
}

interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type RecognitionConstructor = new () => Recognition

function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor
    webkitSpeechRecognition?: RecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export function isWebSpeechSupported(): boolean {
  return recognitionConstructor() !== undefined
}

const ERROR_CODES: Record<string, VoiceErrorCode> = {
  'not-allowed': 'not-allowed',
  'service-not-allowed': 'not-allowed',
  'no-speech': 'no-speech',
  network: 'network',
  aborted: 'aborted',
  'audio-capture': 'not-allowed',
}

// Con continuous, Chrome no corta en cada pausa: cortamos nosotros
export const SILENCE_STOP_MS = 3000
export const MAX_LISTEN_MS = 30000

// Android a veces repite en cada resultado lo ya dicho: no lo duplicamos
function joinTranscript(previous: string, next: string): string {
  const text = next.trim()
  if (!previous || !text) return previous || text
  if (text.toLowerCase().startsWith(previous.toLowerCase())) return text
  return `${previous} ${text}`
}

export function startWebSpeech(
  lang: string,
  onInterim: (text: string) => void,
): VoiceSession {
  const Ctor = recognitionConstructor()
  if (!Ctor) {
    return {
      result: Promise.reject(new VoiceError('unsupported')),
      stop: () => {},
      abort: () => {},
    }
  }
  if (!navigator.onLine) {
    return {
      result: Promise.reject(new VoiceError('network')),
      stop: () => {},
      abort: () => {},
    }
  }

  const recognition = new Ctor()
  recognition.lang = lang
  recognition.interimResults = true
  recognition.continuous = true
  recognition.maxAlternatives = 1

  let finalText = ''
  let failure: VoiceError | null = null
  let silenceTimer: ReturnType<typeof setTimeout> | undefined
  const maxTimer = setTimeout(() => recognition.stop(), MAX_LISTEN_MS)

  const result = new Promise<string>((resolve, reject) => {
    recognition.onresult = (event) => {
      let interim = ''
      finalText = ''
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) finalText = joinTranscript(finalText, r[0].transcript)
        else interim += r[0].transcript
      }
      onInterim(joinTranscript(finalText, interim))
      clearTimeout(silenceTimer)
      silenceTimer = setTimeout(() => recognition.stop(), SILENCE_STOP_MS)
    }
    recognition.onerror = (event) => {
      failure = new VoiceError(ERROR_CODES[event.error] ?? 'unknown')
    }
    recognition.onend = () => {
      clearTimeout(silenceTimer)
      clearTimeout(maxTimer)
      const text = finalText.trim()
      if (failure) reject(failure)
      else if (text) resolve(text)
      else reject(new VoiceError('no-speech'))
    }
  })

  recognition.start()

  return {
    result,
    stop: () => recognition.stop(),
    abort: () => {
      failure = new VoiceError('aborted')
      recognition.abort()
    },
  }
}
