import englishModelUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url&no-inline'
import indonesianModelUrl from '@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz?url&no-inline'
import workerPath from 'tesseract.js/dist/worker.min.js?url&no-inline'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url&no-inline'

import { receiptPhotoBounds } from './receiptPhoto'

const MAX_FILE_BYTES = 15 * 1024 * 1024
const MAX_IMAGE_PIXELS = 20_000_000
const OCR_TIMEOUT_MS = 60_000
const LSTM_ONLY = 1

export type ReceiptOcrErrorCode =
  | 'file-too-large'
  | 'unsupported-format'
  | 'invalid-image'
  | 'ocr-failed'
  | 'timeout'

export class ReceiptOcrError extends Error {
  readonly code: ReceiptOcrErrorCode

  constructor(code: ReceiptOcrErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ReceiptOcrError'
    this.code = code
  }
}

async function prepareImage(file: File): Promise<Blob> {
  if (file.size > MAX_FILE_BYTES) {
    throw new ReceiptOcrError('file-too-large', 'Receipt images must be 15 MiB or smaller.')
  }
  if (file.size === 0) {
    throw new ReceiptOcrError('invalid-image', 'The receipt image is empty.')
  }

  // File pickers may leave the MIME type blank. Check the actual image signature.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const jpeg = [0xff, 0xd8, 0xff].every((byte, index) => header[index] === byte)
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => header[index] === byte)
  const webp = [0x52, 0x49, 0x46, 0x46].every((byte, index) => header[index] === byte)
    && [0x57, 0x45, 0x42, 0x50].every((byte, index) => header[8 + index] === byte)
  if (!jpeg && !png && !webp) {
    throw new ReceiptOcrError('unsupported-format', 'Choose a JPEG, PNG, or WebP receipt image.')
  }

  const image = await createImageBitmap(file).catch((cause: unknown) => {
    throw new ReceiptOcrError('invalid-image', 'The receipt image could not be decoded.', { cause })
  })
  try {
    if (image.width * image.height > MAX_IMAGE_PIXELS) {
      throw new ReceiptOcrError('file-too-large', 'Receipt images must be 20 megapixels or smaller.')
    }

    // Normalize WebP, EXIF orientation, and transparent backgrounds before OCR.
    const canvas = document.createElement('canvas')
    try {
      const sampleScale = Math.min(1, 240 / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * sampleScale))
      canvas.height = Math.max(1, Math.round(image.height * sampleScale))
      const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
      if (!context) throw new Error('Could not create a receipt image canvas.')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const crop = receiptPhotoBounds(context.getImageData(0, 0, canvas.width, canvas.height))
      const x = (crop?.x ?? 0) * image.width
      const y = (crop?.y ?? 0) * image.height
      const width = (crop?.width ?? 1) * image.width
      const height = (crop?.height ?? 1) * image.height
      const scale = Math.min(3, Math.max(1, 780 / width), 2800 / Math.max(width, height))
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height)

      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob)
          else reject(new Error('Could not encode the receipt image.'))
        }, 'image/png')
      })
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    image.close()
  }
}

async function fetchModel(code: string, url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Could not load receipt OCR model ${code} (${response.status}).`)
  return { code, data: new Uint8Array(await response.arrayBuffer()) }
}

type WorkerAction = 'load' | 'loadLanguage' | 'initialize' | 'recognize'

// The adapter owns the native worker and sends one job at a time using Tesseract.js 7's protocol.
async function runJob<Result = unknown>(
  worker: Worker,
  action: WorkerAction,
  payload: object,
  signal: AbortSignal,
): Promise<Result> {
  signal.throwIfAborted()
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  try {
    return await new Promise<Result>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), options)
      worker.addEventListener('error', (event) => reject(new Error(event.message)), options)
      worker.addEventListener('messageerror', () => reject(new Error('Could not read the OCR worker reply.')), options)
      worker.addEventListener('message', ({ data }) => {
        if (data.jobId !== action) return
        if (data.status === 'resolve') resolve(data.data)
        if (data.status === 'reject') reject(new Error(String(data.data)))
      }, options)
      worker.postMessage({ workerId: 'receipt', jobId: action, action, payload })
    })
  } finally {
    listeners.abort()
  }
}

/** Runs OCR locally and returns trimmed text, or an empty string when no text is recognized. */
export async function recognizeReceipt(file: File): Promise<string> {
  const controller = new AbortController()
  const { signal } = controller
  let worker: Worker | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined

  try {
    const image = new Uint8Array(await (await prepareImage(file)).arrayBuffer())
    timeout = setTimeout(() => {
      controller.abort(new ReceiptOcrError('timeout', 'Receipt OCR took too long.'))
    }, OCR_TIMEOUT_MS)

    const languages = await Promise.all([
      fetchModel('ind', indonesianModelUrl, signal),
      fetchModel('eng', englishModelUrl, signal),
    ])
    signal.throwIfAborted()

    worker = new Worker(workerPath)
    await runJob(worker, 'load', {
      options: { lstmOnly: true, corePath: new URL(corePath, window.location.href).href },
    }, signal)
    // The bundled model URLs are hashed. Load their bytes, then initialize by language code.
    await runJob(worker, 'loadLanguage', { langs: languages, options: { cacheMethod: 'none' } }, signal)
    const langs = languages.map(({ code }) => code).join('+')
    await runJob(worker, 'initialize', { langs, oem: LSTM_ONLY }, signal)
    const { text } = await runJob<{ text: string }>(worker, 'recognize', {
      image, options: {}, output: { text: true },
    }, signal)
    return text.trim()
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof ReceiptOcrError) throw cause
    throw new ReceiptOcrError('ocr-failed', 'Receipt OCR failed.', { cause })
  } finally {
    clearTimeout(timeout)
    controller.abort()
    worker?.terminate()
  }
}
