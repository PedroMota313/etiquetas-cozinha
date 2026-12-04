import { useEffect, useState, type RefObject } from 'react'
import { desenharEtiqueta, type TamanhoPx } from '../etiqueta/desenhar'
import { carregarFontes } from '../etiqueta/fontes'
import type { ConteudoEtiqueta } from '../etiqueta/layout'
import { PX_POR_MM } from '../etiqueta/desenhar'

interface Props {
  canvasRef: RefObject<HTMLCanvasElement | null>
  conteudo: ConteudoEtiqueta
  tamanho: TamanhoPx
}

/** Pré-visualização fiel: é o mesmo bitmap preto e branco que vai para a impressora e para o PNG. */
export function Previa({ canvasRef, conteudo, tamanho }: Props) {
  const [fontesProntas, setFontesProntas] = useState(false)

  useEffect(() => {
    let ativo = true
    void carregarFontes().then(() => ativo && setFontesProntas(true))
    return () => {
      ativo = false
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null || !fontesProntas) return
    desenharEtiqueta(canvas, conteudo, tamanho)
  }, [canvasRef, conteudo, tamanho, fontesProntas])

  const mm = (px: number) => (px / PX_POR_MM).toLocaleString('pt-BR', { maximumFractionDigits: 1 })

  return (
    <figure className="previa">
      <div className="papel">
        <canvas
          ref={canvasRef}
          width={tamanho.largura}
          height={tamanho.altura}
          role="img"
          aria-label={`Prévia da etiqueta: ${conteudo.descricao}, validade ${conteudo.validade}`}
        />
      </div>
      <figcaption>
        Prévia · área impressa {mm(tamanho.largura)} × {mm(tamanho.altura)} mm
      </figcaption>
    </figure>
  )
}
