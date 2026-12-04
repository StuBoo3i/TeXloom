const maxCanvasPixels = 12_000_000
const maxCanvasDimension = 8192

export function pdfCanvasResolution(cssWidth: number, cssHeight: number, pixelRatio: number, zoom: number) {
  const preferredScale = Math.max(pixelRatio, zoom > 1 ? 1.5 : 1)
  const outputScale = Math.min(
    preferredScale,
    Math.sqrt(maxCanvasPixels / (cssWidth * cssHeight)),
    maxCanvasDimension / Math.max(cssWidth, cssHeight),
  )
  const width = Math.max(1, Math.floor(cssWidth * outputScale))
  const height = Math.max(1, Math.floor(cssHeight * outputScale))
  return { width, height, transform: [width / cssWidth, 0, 0, height / cssHeight, 0, 0] }
}
