import { binarizarPixels } from './binarizar'
import { fonteCanvas } from './fontes'
import { LARGURA_BASE, LINHAS_EM_BRANCO_NO_RODAPE, calcularLayout, type ConteudoEtiqueta } from './layout'

/** 203 dpi ≈ 8 pontos por milímetro. */
export const PX_POR_MM = 8
/** Largura da cabeça de impressão da B1: 384 pontos = 48 mm. */
export const LARGURA_MAX_PX = LARGURA_BASE

export interface TamanhoPx {
  largura: number
  altura: number
}

/**
 * Converte o tamanho da etiqueta em mm para pixels de impressão.
 * A largura é limitada à cabeça da B1 (48 mm) e arredondada para múltiplo de 8.
 */
export function tamanhoEmPx(larguraMm: number, alturaMm: number): TamanhoPx {
  const largura = Math.min(LARGURA_MAX_PX, Math.floor((larguraMm * PX_POR_MM) / 8) * 8)
  const altura = Math.round(alturaMm * PX_POR_MM)
  return { largura: Math.max(8, largura), altura: Math.max(8, altura) }
}

/** Desenha a etiqueta no canvas, já em preto e branco puros (o mesmo bitmap vai para a prévia, o PNG e a B1). */
export function desenharEtiqueta(canvas: HTMLCanvasElement, conteudo: ConteudoEtiqueta, tamanho: TamanhoPx): void {
  const { largura, altura } = tamanho
  if (canvas.width !== largura) canvas.width = largura
  if (canvas.height !== altura) canvas.height = altura
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (ctx === null) throw new Error('Este navegador não consegue desenhar a etiqueta (canvas indisponível).')

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, largura, altura)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  const medir = (texto: string, tamanhoPx: number, negrito: boolean) => {
    ctx.font = fonteCanvas(tamanhoPx, negrito)
    return ctx.measureText(texto).width
  }

  const layout = calcularLayout(conteudo, largura, altura, medir)
  for (const op of layout.operacoes) {
    if (op.tipo === 'retangulo') {
      ctx.fillStyle = '#000000'
      ctx.fillRect(op.x, op.y, op.largura, op.altura)
    } else {
      ctx.font = fonteCanvas(op.tamanho, op.negrito)
      ctx.fillStyle = op.cor === 'branco' ? '#ffffff' : '#000000'
      ctx.fillText(op.texto, op.x, op.y)
    }
  }

  const imagem = ctx.getImageData(0, 0, largura, altura)
  binarizarPixels(imagem.data, largura, altura, 140, LINHAS_EM_BRANCO_NO_RODAPE)
  ctx.putImageData(imagem, 0, 0)
}
