import '@tensorflow/tfjs-backend-cpu'
import * as tf from '@tensorflow/tfjs-core'
import * as mobilenet from '@tensorflow-models/mobilenet'

let modelPromise

function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      await tf.setBackend('cpu')
      await tf.ready()
      return mobilenet.load({ version: 1, alpha: 0.25 })
    })()
  }
  return modelPromise
}

self.onmessage = async (event) => {
  const data = event.data
  if (!data) return
  if (data.type === 'preload') {
    try {
      await loadModel()
      self.postMessage({ type: 'ready' })
    } catch (error) {
      self.postMessage({ type: 'error', message: String(error?.message || error) })
    }
    return
  }
  if (data.type !== 'classify') return
  try {
    const model = await loadModel()
    const pixels = new Uint8ClampedArray(data.buffer)
    const image = new ImageData(pixels, data.width, data.height)
    const predictions = await model.classify(image, 5)
    self.postMessage({
      type: 'result',
      id: data.id,
      predictions: predictions.map((row) => ({ className: row.className, probability: row.probability })),
    })
  } catch (error) {
    self.postMessage({ type: 'error', id: data.id, message: String(error?.message || error) })
  }
}
