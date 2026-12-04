import { normalizar } from './texto'

/** Tipos de conservação aceitos na etiqueta. */
export type Tipo = 'resfriado' | 'congelado' | 'ambiente'

export const TIPOS: readonly Tipo[] = ['resfriado', 'congelado', 'ambiente']

/** Uma linha da aba Config: tipo | faixa_temperatura | dias_padrao. */
export interface ConfigTipo {
  tipo: Tipo
  /** Nome como aparece na planilha, ex.: "Temperatura ambiente". */
  nome: string
  /** Ex.: "0 a 5 °C". */
  faixaTemperatura: string
  /** Prazo padrão em dias; null quando a célula está vazia. */
  diasPadrao: number | null
}

/** Uma linha da aba Itens. */
export interface Item {
  descricao: string
  tipoPadrao: Tipo | null
  /**
   * Prazo do item por tipo (dias_resfriado, dias_congelado, dias_ambiente).
   * null = célula vazia (usa o padrão do tipo); 'invalido' = célula preenchida que não dá para ler (obriga digitar a validade).
   */
  dias: Record<Tipo, number | null | 'invalido'>
  ativo: boolean
}

/** Uma linha da aba Equipe. */
export interface Membro {
  nome: string
  ativo: boolean
}

export interface Dados {
  itens: Item[]
  equipe: Membro[]
  config: ConfigTipo[]
}

/**
 * Valores iniciais da aba Config, usados até a planilha ser sincronizada.
 * São só referência: a cozinha deve confirmar com a nutricionista/Vigilância Sanitária.
 */
export const CONFIG_PADRAO: ConfigTipo[] = [
  { tipo: 'resfriado', nome: 'Resfriado', faixaTemperatura: '0 a 5 °C', diasPadrao: 3 },
  { tipo: 'congelado', nome: 'Congelado', faixaTemperatura: '-18 °C ou menos', diasPadrao: 30 },
  { tipo: 'ambiente', nome: 'Temperatura ambiente', faixaTemperatura: 'Temp. ambiente', diasPadrao: null },
]

/** Converte o texto da planilha ("Resfriado", "CONGELADO", "Temperatura ambiente"...) no tipo. */
export function paraTipo(texto: unknown): Tipo | null {
  if (typeof texto !== 'string') return null
  const t = normalizar(texto)
  if (t.startsWith('resfriad') || t === 'refrigerado') return 'resfriado'
  if (t.startsWith('congelad')) return 'congelado'
  if (t.includes('ambiente')) return 'ambiente'
  return null
}

/**
 * Lê uma célula de prazo: "3", 3, "3 dias", "1 dia". Fração é arredondada para baixo (nunca aumenta o prazo).
 * Vazio → null; preenchido mas ilegível ("três", "-1", data) → 'invalido'.
 */
export function lerDias(valor: unknown): number | null | 'invalido' {
  if (valor === null || valor === undefined) return null
  if (typeof valor === 'string' && valor.trim() === '') return null
  if (typeof valor === 'number') return Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : 'invalido'
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:dias?)?\s*$/i.exec(String(valor))
  return m ? Math.floor(Number(m[1].replace(',', '.'))) : 'invalido'
}

/** Prazo padrão da aba Config: vazio ou ilegível vira null (obriga digitar a validade). */
export function paraDias(valor: unknown): number | null {
  const dias = lerDias(valor)
  return dias === 'invalido' ? null : dias
}

/** Interpreta a coluna "ativo": só desativa com FALSO/NÃO/0 explícitos; vazio conta como ativo. */
export function paraAtivo(valor: unknown): boolean {
  if (valor === false || valor === 0) return false
  if (typeof valor === 'string') {
    const t = normalizar(valor)
    return !['falso', 'false', 'nao', 'n', '0', 'inativo'].includes(t)
  }
  return true
}

export function configDoTipo(config: ConfigTipo[], tipo: Tipo): ConfigTipo {
  return config.find((c) => c.tipo === tipo) ?? CONFIG_PADRAO.find((c) => c.tipo === tipo)!
}
