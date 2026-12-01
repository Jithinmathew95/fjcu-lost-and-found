const RULES = [
  [/umbrella/, 'umbrellas'],
  [/wallet|purse/, 'wallets'],
  [/backpack|bag|mailbag|pocketbook/, 'bags'],
  [/bottle|canteen|flask/, 'water_bottles'],
  [/laptop|notebook computer|cellphone|cellular|phone|mouse|keyboard|remote|headphone|earphone|earbud|airpod|headset|camera|ipad|tablet|charger/, 'electronics'],
  [/jersey|sweatshirt|jean|suit|coat|shirt|cardigan|sock|vest|cloak|gown|kimono/, 'clothing'],
  [/book|binder|notebook|comic|envelope/, 'books'],
  [/key/, 'keys'],
  [/badge|id card|license|passport/, 'id_cards'],
]

const MIN_PROBABILITY = 0.12
const SIZE = 224

let worker
let workerFailed = false
let requestSeq = 0
const waiters = new Map()

function finishWaiter(id, predictions) {
  const waiter = waiters.get(id)
  if (!waiter) return
  waiters.delete(id)
  waiter(predictions)
}

function getWorker() {
  if (workerFailed) return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('./tagPhoto.worker.js', import.meta.url), { type: 'module' })
  } catch {
    workerFailed = true
    return null
  }
  worker.onmessage = (event) => {
    const data = event.data || {}
    if (!data.id) return
    finishWaiter(data.id, data.type === 'result' ? data.predictions : null)
  }
  worker.onerror = () => {
    workerFailed = true
    for (const id of waiters.keys()) finishWaiter(id, null)
  }
  worker.postMessage({ type: 'preload' })
  return worker
}

export function preloadTagger() {
  getWorker()
}

function firstLabel(className) {
  return String(className || '').split(',')[0].replace(/_/g, ' ').trim()
}

function titleFromLabel(label) {
  return label.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function interpret(predictions) {
  for (const row of predictions || []) {
    const text = String(row.className || '').toLowerCase()
    const label = firstLabel(row.className).toLowerCase()
    const match = RULES.find(([pattern]) => pattern.test(text))
    if (!match || !(row.probability >= MIN_PROBABILITY)) continue
    return { slug: match[1], label, title: titleFromLabel(label) }
  }
  return null
}

async function shrinkToImageData(file) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const scale = Math.min(SIZE / bitmap.width, SIZE / bitmap.height)
  const width = bitmap.width * scale
  const height = bitmap.height * scale
  context.fillStyle = '#f4efe4'
  context.fillRect(0, 0, SIZE, SIZE)
  context.drawImage(bitmap, (SIZE - width) / 2, (SIZE - height) / 2, width, height)
  bitmap.close?.()
  return context.getImageData(0, 0, SIZE, SIZE)
}

export function suggestFromPhoto(file) {
  return new Promise((resolve) => {
    let settled = false
    const id = `photo-${requestSeq += 1}`
    function finish(value) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      waiters.delete(id)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), 5000)
    const activeWorker = getWorker()
    if (!activeWorker) {
      finish(null)
      return
    }
    waiters.set(id, (predictions) => finish(interpret(predictions)))
    shrinkToImageData(file).then((image) => {
      if (settled) return
      activeWorker.postMessage({
        type: 'classify',
        id,
        buffer: image.data.buffer,
        width: image.width,
        height: image.height,
      }, [image.data.buffer])
    }).catch(() => finish(null))
  })
}
