import { describe, expect, it } from 'vitest'
import { acharItem, buscarItens } from './busca'
import type { Item } from './tipos'

const item = (descricao: string, ativo = true): Item => ({
  descricao,
  tipoPadrao: null,
  dias: { resfriado: null, congelado: null, ambiente: null },
  ativo,
})

const itens = [
  item('Frango desfiado'),
  item('Feijão cozido'),
  item('Filé de frango grelhado'),
  item('Farofa'),
  item('Frango assado', false),
]

describe('buscarItens', () => {
  it('ignora acento e maiúscula', () => {
    expect(buscarItens(itens, 'FEIJAO').map((i) => i.descricao)).toEqual(['Feijão cozido'])
  })

  it('põe primeiro o que começa com o termo', () => {
    expect(buscarItens(itens, 'fra').map((i) => i.descricao)).toEqual(['Frango desfiado', 'Filé de frango grelhado'])
  })

  it('não mostra itens inativos', () => {
    expect(buscarItens(itens, 'assado')).toEqual([])
  })

  it('termo vazio não lista nada', () => {
    expect(buscarItens(itens, '   ')).toEqual([])
  })
})

describe('acharItem', () => {
  it('acha pelo nome exato, sem acento e com espaços sobrando', () => {
    expect(acharItem(itens, '  feijao   COZIDO ')?.descricao).toBe('Feijão cozido')
  })

  it('não acha nome parcial', () => {
    expect(acharItem(itens, 'feijão')).toBeUndefined()
  })
})
