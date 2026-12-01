const RULES = [
  [/umbrella/, 'umbrellas'],
  [/wallet|purse/, 'wallets'],
  [/backpack|bag|mailbag|pocketbook/, 'bags'],
  [/bottle|canteen|flask/, 'water_bottles'],
  [/laptop|notebook computer|cellphone|cellular|phone|mouse|keyboard|remote|headphone|camera|ipad|tablet/, 'electronics'],
  [/jersey|sweatshirt|jean|suit|coat|shirt|cardigan|sock|vest|cloak|gown|kimono/, 'clothing'],
  [/book|binder|notebook|comic|envelope/, 'books'],
  [/key/, 'keys'],
  [/badge|id card|license|passport/, 'id_cards'],
]

function titleFromClass(className) {
  const words = className.split(',')[0].replace(/_/g, ' ').trim()
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export async function suggestFromPhoto(file) {
  const tf = await import('@tensorflow/tfjs')
  await tf.setBackend('webgl')
  await tf.ready()
  const mobilenet = await import('@tensorflow-models/mobilenet')
  const model = await mobilenet.load({ version: 2, alpha: 0.5 })
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const predictions = await model.classify(image, 5)
    const labels = predictions.map((row) => row.className.toLowerCase())
    let slug = 'other'
    for (const label of labels) {
      const match = RULES.find(([pattern]) => pattern.test(label))
      if (match) {
        slug = match[1]
        break
      }
    }
    return { slug, title: titleFromClass(predictions[0]?.className || 'Item') }
  } finally {
    URL.revokeObjectURL(url)
  }
}
