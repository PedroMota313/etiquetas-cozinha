import { normalizar } from './texto'
import type { Item } from './tipos'

/**
 * Itens ativos que combinam com o que foi digitado, sem diferenciar acento ou maiúscula.
 * Ordem: igual → começa com → alguma palavra começa com → contém; depois alfabética.
 */
export function buscarItens(itens: Item[], termo: string, limite = 8): Item[] {
  const t = normalizar(termo)
  if (t === '') return []
  const pontuados: { item: Item; nota: number }[] = []
  for (const item of itens) {
    if (!item.ativo) continue
    const d = normalizar(item.descricao)
    let nota: number
    if (d === t) nota = 0
    else if (d.startsWith(t)) nota = 1
    else if (d.split(' ').some((palavra) => palavra.startsWith(t))) nota = 2
    else if (d.includes(t)) nota = 3
    else continue
    pontuados.push({ item, nota })
  }
  return pontuados
    .sort((a, b) => a.nota - b.nota || a.item.descricao.localeCompare(b.item.descricao, 'pt-BR'))
    .slice(0, limite)
    .map((p) => p.item)
}

/** Item ativo com exatamente esta descrição (ignorando acento, maiúscula e espaços). */
export function acharItem(itens: Item[], descricao: string): Item | undefined {
  const t = normalizar(descricao)
  if (t === '') return undefined
  return itens.find((i) => i.ativo && normalizar(i.descricao) === t)
}
