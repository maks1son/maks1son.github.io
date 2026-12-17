import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { textTables } from './import-geometry.js'
import { recognizeTables } from './import-ocr.js'

export const whole = Object.freeze([0,0,100,100])
export const isVisual = file => /\.(?:pdf|jpe?g|png)$/i.test(file.name || '') ||
  ['image/jpeg','image/png','application/pdf'].includes(file.type)

function canvasFor(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1 ||
      width > 6000 || height > 6000 || width * height > 20000000)
    throw new Error('Не удалось прочитать размеры изображения.')
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

export async function openVisual(file, signal) {
  signal.throwIfAborted()
  if (file.size > 32 * 1024 * 1024) throw new Error('Файл больше 32 МБ. Выберите нужный диапазон или страницу отдельно.')
  if (!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf') {
    const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer())
    if (!(signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff) &&
        ![137,80,78,71,13,10,26,10].every((b,i) => signature[i] === b))
      throw new Error('Ожидается изображение JPEG или PNG.')
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const close = () => image.close()
    if (signal.aborted || image.width * image.height > 64e6) {
      close()
      signal.throwIfAborted()
      throw new Error('Выберите снимок до 64 Мп.')
    }
    return {
      count: 1, close, kind: 'image',
      async render() {
        const ratio = Math.min(1, 3600 / Math.max(image.width, image.height))
        const canvas = canvasFor(image.width * ratio, image.height * ratio)
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        return { canvas, words: [] }
      },
    }
  }

  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc ||= new URL(pdfWorkerUrl, import.meta.url).href
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const loading = pdf.getDocument({ data, isEvalSupported: false, useSystemFonts: true, enableXfa: false,
    maxImageSize: 64000000, stopAtErrors: true })
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', close)
    loading.destroy().catch(() => {})
  }
  signal.addEventListener('abort', close, { once: true })
  try {
    const source = await loading.promise
    signal.throwIfAborted()
    return {
      kind: 'pdf', count: source.numPages, close,
      async render(number, renderSignal) {
        const page = await source.getPage(number)
        let cancel
        try {
          renderSignal.throwIfAborted()
          const size = page.getViewport({ scale: 1 })
          const viewport = page.getViewport({ scale: Math.min(3.3, 3000 / Math.max(size.width, size.height)) })
          const canvas = canvasFor(viewport.width, viewport.height)
          const task = page.render({ canvasContext: canvas.getContext('2d'), viewport, annotationMode: pdf.AnnotationMode.DISABLE })
          cancel = () => task.cancel()
          renderSignal.addEventListener('abort', cancel, { once: true })
          await task.promise
          renderSignal.throwIfAborted()
          const { items } = await page.getTextContent().catch(() => ({ items: [] }))
          const words = []
          for (const item of items) {
            if (!item.str?.trim() || !item.transform) continue
            const [a,b,c,d,x,y] = pdf.Util.transform(viewport.transform, item.transform)
            if (Math.abs(b) > Math.abs(a) * .15) continue // Read rotated text from pixels instead.
            words.push({ text: item.str.trim(), left: x, right: x + item.width * viewport.scale,
              y, height: Math.hypot(c, d) })
          }
          return { canvas, words }
        } finally {
          if (cancel) renderSignal.removeEventListener('abort', cancel)
          page.cleanup()
        }
      },
    }
  } catch (error) {
    close()
    if (error.name === 'PasswordException') throw new Error('PDF защищён паролем. Выберите разрешённый фрагмент или введите значения вручную.')
    throw error
  }
}

export function pixels(original, region, rotation) {
  const [x,y,w,h] = region
  if (region.length !== 4 || !region.every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 ||
      x + w > 100.0001 || y + h > 100.0001 || !Number.isFinite(rotation))
    throw new Error('Область выходит за границы изображения.')
  const sx = original.width * x / 100, sy = original.height * y / 100
  const sw = original.width * w / 100, sh = original.height * h / 100
  if (sw < 20 || sh < 20) throw new Error('Выделите область крупнее.')
  const radians = rotation * Math.PI / 180
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians))
  const width = sw * cos + sh * sin, height = sw * sin + sh * cos
  const ratio = Math.min(1, 3600 / Math.max(width, height))
  const canvas = canvasFor(Math.round(width * ratio), Math.round(height * ratio))
  const ctx = canvas.getContext('2d')
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(radians)
  ctx.scale(ratio, ratio)
  ctx.drawImage(original, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh)
  ctx.resetTransform()
  return canvas
}

export async function extractTables(preview, { page = 1, region = whole, rotation = 0, forceOCR = false, signal, progress }) {
  signal.throwIfAborted()
  const { canvas, words } = preview
  const [x,y,w,h] = region
  if (words.length && !forceOCR && !rotation) {
    const inside = words.filter(word => word.left >= x * canvas.width / 100 && word.right <= (x+w) * canvas.width / 100 &&
        word.y >= y * canvas.height / 100 && word.y <= (y+h) * canvas.height / 100)
    const tables = textTables(inside, page)
    if (tables.length) return tables.map(table => ({ ...table, region, rotation }))
  }
  const cropped = pixels(canvas, region, rotation)
  try {
    const result = await recognizeTables(cropped, { signal, progress })
    signal.throwIfAborted()
    if (!result?.length) throw new Error('Не нашли таблицу. Выделите область или заполните вручную.')
    return result.map((entry,index) => ({
      ...entry, name: entry.name || 'Стр. ' + page + ' · таблица ' + (index + 1),
      page: String(page), method: 'ocr', rotation,
      region: !rotation && entry.region
        ? [x+w*entry.region[0]/100, y+h*entry.region[1]/100, w*entry.region[2]/100, h*entry.region[3]/100]
        : region,
    }))
  } finally { cropped.width = cropped.height = 0 }
}
