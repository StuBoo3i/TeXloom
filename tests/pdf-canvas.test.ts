import assert from 'node:assert/strict'
import test from 'node:test'
import { pdfCanvasResolution } from '../client/src/pdf-canvas'

test('PDF 画布按屏幕像素密度重绘，缩放后增加普通屏幕的采样率', () => {
  assert.deepEqual(pdfCanvasResolution(600, 840, 1, 1), { width: 600, height: 840, transform: [1, 0, 0, 1, 0, 0] })
  assert.deepEqual(pdfCanvasResolution(600, 840, 2, 1), { width: 1200, height: 1680, transform: [2, 0, 0, 2, 0, 0] })
  assert.deepEqual(pdfCanvasResolution(1200, 1680, 1, 2), { width: 1800, height: 2520, transform: [1.5, 0, 0, 1.5, 0, 0] })
})

test('PDF 画布限制总像素和单边尺寸，且整数位图仍对应原显示尺寸', () => {
  const viewport = { width: 1642.7, height: 2322.4 }
  const resolution = pdfCanvasResolution(viewport.width, viewport.height, 3, 2)
  assert.ok(resolution.width * resolution.height <= 12_000_000)
  assert.ok(resolution.width > viewport.width)
  assert.ok(Math.abs(resolution.transform[0] * viewport.width - resolution.width) < 1e-8)
  assert.ok(Math.abs(resolution.transform[3] * viewport.height - resolution.height) < 1e-8)
  assert.equal(pdfCanvasResolution(8000, 40, 3, 2).width, 8192)
})
