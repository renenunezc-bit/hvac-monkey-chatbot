import { colorIndex } from '../engine/diagnose'
/** Shrinks a photo on the device and measures its color. Location data in the original file is dropped. */
export async function readPhoto(file: File) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  const g = c.getContext('2d')!; g.drawImage(bmp, 0, 0, c.width, c.height)
  const s = document.createElement('canvas'); s.width = s.height = 160; const h = s.getContext('2d')!; h.drawImage(bmp, 0, 0, 160, 160)
  return { url: c.toDataURL('image/jpeg', 0.82), color: colorIndex(h.getImageData(0, 0, 160, 160).data) }
}
export async function squareLogo(file: File) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.9)
}
