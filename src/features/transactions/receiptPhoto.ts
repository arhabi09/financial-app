/** Detect a bright sheet occupying the centre of a photo with a darker background. */
export function receiptPhotoBounds(pixels: ImageData) {
  const { data, width, height } = pixels
  const paper = new Uint8Array(width * height)
  for (let i = 0; i < paper.length; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    if (g >= 135 && b >= 105 && (r + 2 * g + b) / 4 >= 157 && Math.max(r, g, b) - Math.min(r, g, b) <= 95) paper[i] = 1
  }

  const queue = new Int32Array(width * height)
  let best: { left: number; top: number; right: number; bottom: number; area: number } | undefined
  for (let seed = 0; seed < paper.length; seed++) {
    if (!paper[seed]) continue
    queue[0] = seed
    paper[seed] = 0
    let length = 1
    let left = width, top = height, right = 0, bottom = 0
    function visit(index: number) {
      if (!paper[index]) return
      paper[index] = 0
      queue[length++] = index
    }
    for (let head = 0; head < length; head++) {
      const i = queue[head]
      const x = i % width
      const y = Math.floor(i / width)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      if (x > 0) visit(i - 1)
      if (x + 1 < width) visit(i + 1)
      if (y > 0) visit(i - width)
      if (y + 1 < height) visit(i + width)
    }
    const boxWidth = right - left + 1
    const boxHeight = bottom - top + 1
    if (length < paper.length * 0.14 || length < boxWidth * boxHeight * 0.65 ||
      left > width * 0.55 || right < width * 0.45 || top > height * 0.4 || bottom < height * 0.6 ||
      boxWidth < width * 0.3 || boxHeight < height * 0.55 || boxWidth > boxHeight * 1.4 ||
      boxWidth * boxHeight > paper.length * 0.92) continue
    if (!best || length > best.area) best = { left, top, right, bottom, area: length }
  }

  if (!best) return undefined
  const left = Math.max(0, best.left - 2)
  const top = Math.max(0, best.top - 2)
  const right = Math.min(width, best.right + 3)
  const bottom = Math.min(height, best.bottom + 3)
  return { x: left / width, y: top / height, width: (right - left) / width, height: (bottom - top) / height }
}
