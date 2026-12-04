import { binarizarPixels } from './binarizar'
import type { TamanhoPx } from './desenhar'
import { fonteCanvas } from './fontes'
import { LINHAS_EM_BRANCO_NO_RODAPE } from './layout'

/**
 * Etiqueta de teste para a primeira conexão: moldura na borda da área impressa,
 * cruz no centro e o tamanho escrito. Serve para conferir alinhamento e densidade.
 */
export function desenharEtiquetaDeTeste(canvas: HTMLCanvasElement, tamanho: TamanhoPx): void {
  const { largura, altura } = tamanho
  canvas.width = largura
  canvas.height = altura
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (ctx === null) throw new Error('Este navegador não consegue desenhar a etiqueta (canvas indisponível).')

  const util = altura - LINHAS_EM_BRANCO_NO_RODAPE
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, largura, altura)
  ctx.fillStyle = '#000000'
  // Moldura de 3 pontos nas bordas da área imprimível.
  ctx.fillRect(0, 0, largura, 3)
  ctx.fillRect(0, util - 3, largura, 3)
  ctx.fillRect(0, 0, 3, util)
  ctx.fillRect(largura - 3, 0, 3, util)
  // Cruz central.
  ctx.fillRect(Math.round(largura / 2) - 1, Math.round(util / 2) - 20, 2, 40)
  ctx.fillRect(Math.round(largura / 2) - 20, Math.round(util / 2) - 1, 40, 2)

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'center'
  ctx.font = fonteCanvas(Math.round(altura * 0.16), true)
  ctx.fillText('TESTE', largura / 2, Math.round(util * 0.3))
  ctx.font = fonteCanvas(Math.round(altura * 0.09), false)
  const mm = (px: number) => (px / 8).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  ctx.fillText(`${mm(largura)} × ${mm(altura)} mm · ${largura} × ${altura} pontos`, largura / 2, Math.round(util * 0.82))

  const imagem = ctx.getImageData(0, 0, largura, altura)
  binarizarPixels(imagem.data, largura, altura, 140, LINHAS_EM_BRANCO_NO_RODAPE)
  ctx.putImageData(imagem, 0, 0)
}
