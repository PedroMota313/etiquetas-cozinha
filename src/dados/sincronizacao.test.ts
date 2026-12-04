import { describe, expect, it, vi } from 'vitest'
import { normalizar } from '../dominio/texto'
import { Cadastro } from './cadastro'
import { DADOS_EXEMPLO } from './exemplo'
import { converterDados, mesclar, urlValida, type ClientePlanilha, type Gravacao, type RespostaGravacao } from './planilha'

const URL = 'https://script.google.com/macros/s/AKfycbx-abc_123/exec'

/** "Planilha" em memória que responde como o Code.gs (sem duplicar nomes). */
function planilhaFalsa() {
  const itens: Record<string, unknown>[] = [{ descricao: 'Frango desfiado', tipo_padrao: 'Resfriado', dias_resfriado: '', dias_congelado: '', dias_ambiente: '', ativo: true }]
  const equipe: Record<string, unknown>[] = [{ nome: 'Ana', ativo: true }]
  const config = [
    { tipo: 'Resfriado', faixa_temperatura: '0 a 5 °C', dias_padrao: 3 },
    { tipo: 'Congelado', faixa_temperatura: '-18 °C ou menos', dias_padrao: 30 },
    { tipo: 'Temperatura ambiente', faixa_temperatura: 'Temp. ambiente', dias_padrao: '' },
  ]
  let online = true
  const cliente: ClientePlanilha = {
    ler: async () => {
      if (!online) throw new Error('Sem internet.')
      return converterDados({ ok: true, itens, equipe, config })
    },
    enviar: async (_url, g): Promise<RespostaGravacao> => {
      if (!online) throw new Error('Sem internet.')
      const [lista, nome, linha] =
        g.acao === 'addItem'
          ? [itens, g.descricao, { descricao: g.descricao, tipo_padrao: g.tipo_padrao ?? '', ativo: true }]
          : [equipe, g.nome, { nome: g.nome, ativo: true }]
      const chave = g.acao === 'addItem' ? 'descricao' : 'nome'
      if (!lista.some((l) => normalizar(String(l[chave])) === normalizar(nome))) lista.push(linha)
      return { ok: true }
    },
  }
  return { cliente, itens, ficarOffline: (v: boolean) => (online = !v) }
}

function armazenamentoFalso() {
  const mapa = new Map<string, string>()
  return { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => void mapa.set(k, v) }
}

describe('urlValida', () => {
  it('aceita a URL do Web App (conta pessoal ou Workspace)', () => {
    expect(urlValida(URL)).toBe(true)
    expect(urlValida('https://script.google.com/a/macros/cozinha.com.br/s/AKfy123/exec')).toBe(true)
  })

  it('recusa URL de editor, /dev e http', () => {
    expect(urlValida('https://script.google.com/home/projects/123/edit')).toBe(false)
    expect(urlValida('https://script.google.com/macros/s/AKfy123/dev')).toBe(false)
    expect(urlValida('http://script.google.com/macros/s/AKfy123/exec')).toBe(false)
  })
})

describe('converterDados', () => {
  const base = { ok: true, itens: [], equipe: [], config: [] }

  it('lê prazos, tipo padrão e ativo como a planilha escreve', () => {
    const d = converterDados({
      ...base,
      itens: [
        { descricao: ' Molho  de tomate ', tipo_padrao: 'RESFRIADO', dias_resfriado: 5, dias_congelado: '60', dias_ambiente: '', ativo: true },
        { descricao: 'Velho', tipo_padrao: '', dias_resfriado: '', dias_congelado: '', dias_ambiente: '', ativo: 'FALSO' },
        { descricao: '', ativo: true },
      ],
      equipe: [{ nome: 'Ana', ativo: '' }, { nome: 'Saiu', ativo: false }],
    })
    expect(d.itens).toEqual([
      { descricao: 'Molho de tomate', tipoPadrao: 'resfriado', dias: { resfriado: 5, congelado: 60, ambiente: null }, ativo: true },
      { descricao: 'Velho', tipoPadrao: null, dias: { resfriado: null, congelado: null, ambiente: null }, ativo: false },
    ])
    expect(d.equipe).toEqual([
      { nome: 'Ana', ativo: true },
      { nome: 'Saiu', ativo: false },
    ])
  })

  it('aba Config: vazio obriga digitar a validade; tipo sem linha não inventa prazo', () => {
    const d = converterDados({ ...base, config: [{ tipo: 'Resfriado', faixa_temperatura: '0 a 4 °C', dias_padrao: 2 }, { tipo: 'Temperatura ambiente', faixa_temperatura: 'Temp. ambiente', dias_padrao: '' }] })
    expect(d.config).toEqual([
      { tipo: 'resfriado', nome: 'Resfriado', faixaTemperatura: '0 a 4 °C', diasPadrao: 2 },
      { tipo: 'congelado', nome: 'Congelado', faixaTemperatura: '-18 °C ou menos', diasPadrao: null },
      { tipo: 'ambiente', nome: 'Temperatura ambiente', faixaTemperatura: 'Temp. ambiente', diasPadrao: null },
    ])
  })

  it('prazo do item: aceita "1 dia" e fração (para baixo); texto ilegível nunca vira o padrão do tipo', () => {
    const linha = (dias_resfriado: unknown) => ({ descricao: 'X', tipo_padrao: '', dias_resfriado, dias_congelado: '', dias_ambiente: '', ativo: true })
    const dias = (v: unknown) => converterDados({ ...base, itens: [linha(v)] }).itens[0].dias.resfriado
    expect(dias('1 dia')).toBe(1)
    expect(dias('3 dias')).toBe(3)
    expect(dias('2,5')).toBe(2)
    expect(dias(0.5)).toBe(0)
    expect(dias('')).toBeNull()
    expect(dias('três')).toBe('invalido')
    expect(dias(-1)).toBe('invalido')
    expect(dias(true)).toBe('invalido')
  })

  it('cabeçalho renomeado é recusado (mantém a cópia anterior em vez de apagar itens)', () => {
    expect(() => converterDados({ ...base, itens: [{ 'descrição': 'Frango', dias_resfriado: '', dias_congelado: '', dias_ambiente: '' }] })).toThrow(
      'sem a coluna "descricao"',
    )
    expect(() => converterDados({ ...base, itens: [{ descricao: 'Frango', 'dias resfriado': 1, dias_congelado: '', dias_ambiente: '' }] })).toThrow(
      'dias_resfriado',
    )
  })

  it('erro do Apps Script vira mensagem', () => {
    expect(() => converterDados({ ok: false, mensagem: 'Falta a aba "Itens"' })).toThrow('Falta a aba "Itens"')
    expect(() => converterDados({ ok: true })).toThrow('incompleta')
  })
})

describe('mesclar', () => {
  it('mostra o que está na fila sem duplicar o que já veio da planilha', () => {
    const fila: Gravacao[] = [
      { acao: 'addItem', descricao: 'Pudim', tipo_padrao: 'resfriado' },
      { acao: 'addItem', descricao: 'FRANGO DESFIADO', tipo_padrao: null },
      { acao: 'addMembro', nome: 'Duda' },
    ]
    const d = mesclar(DADOS_EXEMPLO, fila)
    expect(d.itens.filter((i) => normalizar(i.descricao) === 'frango desfiado')).toHaveLength(1)
    expect(d.itens.at(-1)).toMatchObject({ descricao: 'Pudim', tipoPadrao: 'resfriado', ativo: true })
    expect(d.equipe.at(-1)).toEqual({ nome: 'Duda', ativo: true })
  })
})

describe('Cadastro (celular)', () => {
  it('sem planilha configurada usa os dados de exemplo e não tenta sincronizar', async () => {
    const ler = vi.fn()
    const c = new Cadastro(armazenamentoFalso(), { ler, enviar: vi.fn() })
    await c.sincronizar()
    expect(ler).not.toHaveBeenCalled()
    expect(c.obterEstado()).toMatchObject({ dados: DADOS_EXEMPLO, temPlanilha: false, ultimaSincronizacao: null })
  })

  it('critério de aceite: item cadastrado num celular aparece no outro depois de sincronizar', async () => {
    const { cliente } = planilhaFalsa()
    const celularA = new Cadastro(armazenamentoFalso(), cliente)
    const celularB = new Cadastro(armazenamentoFalso(), cliente)
    celularA.definirUrl(URL)
    celularB.definirUrl(URL)
    await Promise.all([celularA.sincronizar(), celularB.sincronizar()])

    celularA.adicionarItem('Pudim de leite', 'resfriado')
    await celularA.sincronizar()
    expect(celularB.obterEstado().dados.itens.some((i) => i.descricao === 'Pudim de leite')).toBe(false)

    await celularB.sincronizar()
    expect(celularB.obterEstado().dados.itens.find((i) => i.descricao === 'Pudim de leite')).toMatchObject({ tipoPadrao: 'resfriado', ativo: true })
  })

  it('offline: o item novo aparece na hora, fica na fila guardada e sobe quando a internet volta', async () => {
    const { cliente, itens, ficarOffline } = planilhaFalsa()
    const armazenamento = armazenamentoFalso()
    const celular = new Cadastro(armazenamento, cliente)
    celular.definirUrl(URL)
    await celular.sincronizar()

    ficarOffline(true)
    const novo = celular.adicionarItem('Bolo de cenoura', 'ambiente')
    await celular.sincronizar()
    expect(novo.descricao).toBe('Bolo de cenoura')
    expect(celular.obterEstado()).toMatchObject({ pendentes: 1, erro: 'Sem internet.' })

    // Reabrir o app (nova instância, mesmo armazenamento) sem internet: dados e fila continuam lá.
    const reaberto = new Cadastro(armazenamento, cliente)
    expect(reaberto.obterEstado().dados.itens.some((i) => i.descricao === 'Frango desfiado')).toBe(true)
    expect(reaberto.obterEstado().dados.itens.some((i) => i.descricao === 'Bolo de cenoura')).toBe(true)
    expect(reaberto.obterEstado().pendentes).toBe(1)

    ficarOffline(false)
    reaberto.definirUrl(URL)
    await reaberto.sincronizar()
    expect(reaberto.obterEstado()).toMatchObject({ pendentes: 0, erro: null })
    expect(itens.some((l) => l.descricao === 'Bolo de cenoura')).toBe(true)
  })

  it('gravou na planilha mas a leitura falhou: o item continua no celular (inclusive depois de reabrir)', async () => {
    const { cliente } = planilhaFalsa()
    const armazenamento = armazenamentoFalso()
    const celular = new Cadastro(armazenamento, cliente)
    celular.definirUrl(URL)
    await celular.sincronizar()

    const lerOriginal = cliente.ler
    cliente.ler = async () => {
      throw new Error('Tempo esgotado.')
    }
    celular.adicionarItem('Pudim', 'resfriado')
    await celular.sincronizar()
    expect(celular.obterEstado()).toMatchObject({ pendentes: 0, erro: 'Tempo esgotado.' })
    expect(celular.obterEstado().dados.itens.some((i) => i.descricao === 'Pudim')).toBe(true)
    expect(new Cadastro(armazenamento, { ...cliente, ler: lerOriginal }).obterEstado().dados.itens.some((i) => i.descricao === 'Pudim')).toBe(true)
  })

  it('item salvo durante uma sincronização também é enviado', async () => {
    const { cliente, itens } = planilhaFalsa()
    let liberar = () => undefined as void
    const lerOriginal = cliente.ler
    cliente.ler = async (url) => {
      await new Promise<void>((r) => (liberar = r))
      cliente.ler = lerOriginal
      return lerOriginal(url)
    }
    const celular = new Cadastro(armazenamentoFalso(), cliente)
    celular.definirUrl(URL) // começa uma sincronização que fica esperando a leitura
    celular.adicionarMembro('Bruno') // nome que também está nos dados de exemplo: precisa ir para a planilha mesmo assim
    liberar()
    await celular.sincronizar()
    await vi.waitFor(() => expect(celular.obterEstado().sincronizando).toBe(false))
    expect(celular.obterEstado().pendentes).toBe(0)
    expect(itens).toHaveLength(1)
    expect(celular.obterEstado().dados.equipe.some((m) => m.nome === 'Bruno')).toBe(true)
  })

  it('gravação recusada de vez sai da fila com aviso; "tente de novo" fica na fila', async () => {
    const enviar = vi
      .fn<ClientePlanilha['enviar']>()
      .mockResolvedValueOnce({ ok: false, mensagem: 'Item sem descrição.', tentarDeNovo: false })
      .mockResolvedValueOnce({ ok: false, mensagem: 'A planilha está ocupada.', tentarDeNovo: true })
    const ler = vi.fn(async () => DADOS_EXEMPLO)
    const celular = new Cadastro(armazenamentoFalso(), { ler, enviar })
    celular.adicionarItem('Ruim', null)
    celular.adicionarItem('Bom', null)
    celular.definirUrl(URL)
    await celular.sincronizar()
    expect(celular.obterEstado()).toMatchObject({ pendentes: 1, erro: 'A planilha está ocupada.' })
    expect(ler).not.toHaveBeenCalled()
  })
})
