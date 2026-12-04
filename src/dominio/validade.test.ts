import { describe, expect, it } from 'vitest'
import { agoraEmSaoPaulo } from './datas'
import { CONFIG_PADRAO, type Item } from './tipos'
import { prazoEmDias, resolverValidade } from './validade'

const frango: Item = {
  descricao: 'Frango desfiado',
  tipoPadrao: 'resfriado',
  dias: { resfriado: null, congelado: null, ambiente: null },
  ativo: true,
}

const molho: Item = {
  descricao: 'Molho de tomate',
  tipoPadrao: 'resfriado',
  dias: { resfriado: 5, congelado: 60, ambiente: null },
  ativo: true,
}

describe('prazoEmDias', () => {
  it('usa o prazo do item para o tipo escolhido', () => {
    expect(prazoEmDias(molho, 'resfriado', CONFIG_PADRAO)).toEqual({ dias: 5, origem: 'item' })
    expect(prazoEmDias(molho, 'congelado', CONFIG_PADRAO)).toEqual({ dias: 60, origem: 'item' })
  })

  it('cai no prazo padrão do tipo (aba Config) quando o item não tem prazo', () => {
    expect(prazoEmDias(frango, 'resfriado', CONFIG_PADRAO)).toEqual({ dias: 3, origem: 'tipo' })
    expect(prazoEmDias(frango, 'congelado', CONFIG_PADRAO)).toEqual({ dias: 30, origem: 'tipo' })
  })

  it('usa o padrão do tipo para texto livre (item fora do cadastro)', () => {
    expect(prazoEmDias(undefined, 'resfriado', CONFIG_PADRAO)).toEqual({ dias: 3, origem: 'tipo' })
  })

  it('fica sem prazo em temperatura ambiente sem cadastro', () => {
    expect(prazoEmDias(undefined, 'ambiente', CONFIG_PADRAO)).toEqual({ dias: null, origem: 'nenhum' })
    expect(prazoEmDias(molho, 'ambiente', CONFIG_PADRAO)).toEqual({ dias: null, origem: 'nenhum' })
  })

  it('aceita prazo zero do item (não cai no padrão)', () => {
    const salada: Item = { ...frango, dias: { resfriado: 0, congelado: null, ambiente: null } }
    expect(prazoEmDias(salada, 'resfriado', CONFIG_PADRAO)).toEqual({ dias: 0, origem: 'item' })
  })

  it('prazo do item ilegível na planilha obriga digitar a validade (não usa o padrão do tipo)', () => {
    const maionese: Item = { ...frango, dias: { resfriado: 'invalido', congelado: null, ambiente: null } }
    expect(prazoEmDias(maionese, 'resfriado', CONFIG_PADRAO)).toEqual({ dias: null, origem: 'invalido' })
    expect(prazoEmDias(maionese, 'congelado', CONFIG_PADRAO)).toEqual({ dias: 30, origem: 'tipo' })
  })

  it('fica sem prazo quando ainda não há tipo escolhido', () => {
    expect(prazoEmDias(frango, null, CONFIG_PADRAO)).toEqual({ dias: null, origem: 'nenhum' })
  })
})

describe('resolverValidade', () => {
  it('critério de aceite: Frango desfiado resfriado sai com +3 dias', () => {
    const manipulacao = agoraEmSaoPaulo(new Date('2026-11-24T17:30:00Z')) // 14:30 em São Paulo
    const prazo = prazoEmDias(frango, 'resfriado', CONFIG_PADRAO)
    const r = resolverValidade({ manipulacao, prazoDias: prazo.dias, manual: null })
    expect(r.valor).toBe('2026-11-27')
    expect(r.automatica).toBe('2026-11-27')
    expect(r.editadaManualmente).toBe(false)
    expect(r.obrigatoria).toBe(false)
  })

  it('calcula a partir da data de São Paulo, perto da meia-noite', () => {
    // 23:30 do dia 24 em São Paulo (já é dia 25 em UTC e no Japão, fuso dos testes).
    const manipulacao = agoraEmSaoPaulo(new Date('2026-11-25T02:30:00Z'))
    expect(resolverValidade({ manipulacao, prazoDias: 3, manual: null }).valor).toBe('2026-11-27')
  })

  it('vira o mês e o ano', () => {
    expect(resolverValidade({ manipulacao: '2026-11-29T10:00', prazoDias: 3, manual: null }).valor).toBe('2026-12-02')
    expect(resolverValidade({ manipulacao: '2026-12-30T22:00', prazoDias: 3, manual: null }).valor).toBe('2027-01-02')
    expect(resolverValidade({ manipulacao: '2026-12-15T08:00', prazoDias: 30, manual: null }).valor).toBe('2027-01-14')
  })

  it('a edição manual vence o cálculo automático', () => {
    const r = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 3, manual: '2026-11-26' })
    expect(r.valor).toBe('2026-11-26')
    expect(r.automatica).toBe('2026-11-27')
    expect(r.editadaManualmente).toBe(true)
    expect(r.obrigatoria).toBe(false)
  })

  it('edição manual igual ao automático não conta como edição', () => {
    const r = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 3, manual: '2026-11-27' })
    expect(r.editadaManualmente).toBe(false)
  })

  it('sem prazo, a validade é obrigatória até ser digitada', () => {
    const vazia = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: null, manual: null })
    expect(vazia.valor).toBeNull()
    expect(vazia.obrigatoria).toBe(true)
    expect(vazia.problema).toBe('Informe a validade: não há prazo cadastrado para este item neste tipo.')

    const digitada = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: null, manual: '2026-12-10' })
    expect(digitada.valor).toBe('2026-12-10')
    expect(digitada.obrigatoria).toBe(true)
    expect(digitada.problema).toBeNull()
  })

  it('avisa quando a validade é anterior à manipulação', () => {
    const r = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 3, manual: '2026-11-20' })
    expect(r.valor).toBe('2026-11-20')
    expect(r.problema).toBe('A validade não pode ser anterior à data de manipulação.')
  })

  it('aceita validade no mesmo dia da manipulação', () => {
    expect(resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 0, manual: null }).problema).toBeNull()
  })

  it('campo apagado pela pessoa fica vazio (não volta sozinho para o automático)', () => {
    const r = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 3, manual: '' })
    expect(r.valor).toBeNull()
    expect(r.automatica).toBe('2026-11-27')
    expect(r.editadaManualmente).toBe(true)
    expect(r.problema).toBe('Informe a validade.')
  })

  it('recusa data manual inválida', () => {
    const r = resolverValidade({ manipulacao: '2026-11-24T14:30', prazoDias: 3, manual: '2026-02-30' })
    expect(r.valor).toBeNull()
    expect(r.problema).toBe('Data de validade inválida.')
  })

  it('sem data de manipulação válida, não calcula', () => {
    const r = resolverValidade({ manipulacao: '', prazoDias: 3, manual: null })
    expect(r.valor).toBeNull()
    expect(r.problema).toBe('Informe a data e hora de manipulação.')
  })
})
