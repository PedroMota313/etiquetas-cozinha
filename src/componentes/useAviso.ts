import { useCallback, useEffect, useRef, useState } from 'react'

export type TipoAviso = 'ok' | 'erro' | 'info'

export interface AvisoAtual {
  texto: string
  tipo: TipoAviso
}

/** Mensagem curta que some sozinha (erros ficam mais tempo). */
export function useAviso() {
  const [aviso, setAviso] = useState<AvisoAtual | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const mostrar = useCallback((texto: string, tipo: TipoAviso = 'info') => {
    clearTimeout(timer.current)
    setAviso({ texto, tipo })
    timer.current = setTimeout(() => setAviso(null), tipo === 'erro' ? 8000 : 4000)
  }, [])

  const fechar = useCallback(() => {
    clearTimeout(timer.current)
    setAviso(null)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  return { aviso, mostrar, fechar }
}
