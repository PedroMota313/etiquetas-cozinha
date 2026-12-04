import { useCallback, useState } from 'react'
import type { Tipo } from './dominio/tipos'

/** Estado guardado no aparelho (localStorage), sobrevive a fechar o app. */
export function useArmazenado<T>(chave: string, padrao: T): [T, (novo: T | ((anterior: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => ler(chave, padrao))
  const definir = useCallback(
    (novo: T | ((anterior: T) => T)) => {
      setValor((anterior) => {
        const proximo = typeof novo === 'function' ? (novo as (a: T) => T)(anterior) : novo
        gravar(chave, proximo)
        return proximo
      })
    },
    [chave],
  )
  return [valor, definir]
}

function ler<T>(chave: string, padrao: T): T {
  try {
    const bruto = localStorage.getItem(chave)
    if (bruto === null) return padrao
    const lido = JSON.parse(bruto) as T
    // Mescla com o padrão para campos novos em versões futuras.
    if (typeof padrao === 'object' && padrao !== null && !Array.isArray(padrao)) return { ...padrao, ...lido }
    return lido
  } catch {
    return padrao
  }
}

function gravar<T>(chave: string, valor: T): void {
  try {
    localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    // Armazenamento cheio ou bloqueado: segue só em memória.
  }
}

export interface Configuracoes {
  /** Tamanho da etiqueta em mm (a B1 imprime no máximo 48 mm de largura). */
  larguraMm: number
  alturaMm: number
  /** Densidade de impressão da B1: 1 (mais claro) a 5 (mais escuro). */
  densidade: number
  /** Minutos sem imprimir até soltar a impressora para outro celular (0 = nunca). */
  minutosParaLiberar: number
  /** URL do Web App do Apps Script (termina em /exec); vazia = sem planilha. */
  urlPlanilha: string
}

/** URL da planilha embutida na publicação (variável URL_PLANILHA do GitHub); vale quando o celular não colou outra. */
export const URL_PLANILHA_PADRAO: string = (import.meta.env.VITE_URL_PLANILHA as string | undefined)?.trim() ?? ''

export const CONFIGURACOES_PADRAO: Configuracoes = {
  larguraMm: 50,
  alturaMm: 30,
  densidade: 3,
  minutosParaLiberar: 3,
  urlPlanilha: '',
}

export function useConfiguracoes() {
  return useArmazenado<Configuracoes>('etiquetas.configuracoes', CONFIGURACOES_PADRAO)
}

export function useUltimoResponsavel() {
  return useArmazenado<string>('etiquetas.ultimoResponsavel', '')
}

export interface Recente {
  descricao: string
  tipo: Tipo | null
}

export const MAX_RECENTES = 6

export function useRecentes() {
  return useArmazenado<Recente[]>('etiquetas.recentes', [])
}
