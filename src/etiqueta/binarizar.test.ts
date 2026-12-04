import { describe, expect, it } from 'vitest'
import { binarizarPixels } from './binarizar'

function pixels(...rgba: number[][]): Uint8ClampedArray {
  return new Uint8ClampedArray(rgba.flat())
}

describe('binarizarPixels', () => {
  it('deixa só preto e branco puros, sem cinza', () => {
    const p = pixels([0, 0, 0, 255], [100, 100, 100, 255], [200, 200, 200, 255], [255, 255, 255, 255])
    binarizarPixels(p, 4, 1, 140)
    expect(Array.from(p)).toEqual([0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255])
  })

  it('trata pixel transparente como branco', () => {
    const p = pixels([0, 0, 0, 0])
    binarizarPixels(p, 1, 1, 140)
    expect(Array.from(p)).toEqual([255, 255, 255, 255])
  })

  it('força as últimas linhas em branco', () => {
    const p = pixels([0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255])
    binarizarPixels(p, 1, 3, 140, 2)
    expect(Array.from(p)).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255])
  })
})
