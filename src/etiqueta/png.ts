import { normalizar } from '../dominio/texto'

/** Nome do arquivo: etiqueta-frango-desfiado-27-11-2026.png */
export function nomeDoArquivo(descricao: string, validade: string): string {
  const slug = normalizar(descricao)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const data = validade.replace(/\//g, '-')
  return ['etiqueta', slug || 'item', data].filter(Boolean).join('-') + '.png'
}

/** Baixa o canvas como PNG (plano B: imprimir pelo app oficial da Niimbot). */
export async function baixarPng(canvas: HTMLCanvasElement, nomeArquivo: string): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (blob === null) throw new Error('Não foi possível gerar o PNG da etiqueta.')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
