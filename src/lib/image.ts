import { MAX_IMAGE_CHARS } from '../db/models'

const MAX_DIM = 1280

/** Resize to <=1280px, re-encode as JPEG (also strips EXIF/GPS). Returns a data URL. */
export async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" bukan gambar.`)
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error(`"${file.name}" tidak bisa dibaca (format tidak didukung browser, mis. HEIC).`)
  }
  const scale = Math.min(1, MAX_DIM / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  for (let q = 0.8; q >= 0.4; q -= 0.1) {
    const url = c.toDataURL('image/jpeg', q)
    if (url.length <= MAX_IMAGE_CHARS) return url
  }
  throw new Error(`"${file.name}" terlalu besar setelah dikompres.`)
}
