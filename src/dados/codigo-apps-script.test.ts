/**
 * Roda o apps-script/Code.gs de verdade (no Node), com uma planilha falsa no lugar dos serviços do Google.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

type Celula = string | number | boolean
type Resposta = { ok: boolean; erro?: string; mensagem?: string; tentarDeNovo?: boolean; duplicado?: boolean; [k: string]: unknown }

const CODIGO = readFileSync(fileURLToPath(new URL('../../apps-script/Code.gs', import.meta.url)), 'utf8')

function carregar(abas: Record<string, Celula[][]>, opcoes: { travaLivre?: boolean } = {}) {
  const aba = (linhas: Celula[][]) => ({
    getDataRange: () => ({ getValues: () => linhas.map((l) => [...l]) }),
    appendRow: (linha: Celula[]) => {
      linhas.push(linha)
    },
  })
  const contexto: Record<string, unknown> = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getSheetByName: (nome: string) => (abas[nome] ? aba(abas[nome]) : null) }),
      flush: () => undefined,
    },
    LockService: { getScriptLock: () => ({ tryLock: () => opcoes.travaLivre ?? true, releaseLock: () => undefined }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (texto: string) => ({ texto, setMimeType() { return this } }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => undefined }) },
    Logger: { log: () => undefined },
  }
  runInNewContext(CODIGO, contexto)
  const get = (acao = 'dados') => JSON.parse((contexto.doGet as (e: unknown) => { texto: string })({ parameter: { acao } }).texto) as Resposta
  const post = (corpo: unknown) =>
    JSON.parse(
      (contexto.doPost as (e: unknown) => { texto: string })({ postData: { contents: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) } }).texto,
    ) as Resposta
  return { get, post, abas }
}

function planilhaPadrao() {
  return {
    Itens: [
      ['descricao', 'tipo_padrao', 'dias_resfriado', 'dias_congelado', 'dias_ambiente', 'ativo'],
      ['Frango desfiado', 'Resfriado', '', 60, '', true],
      ['', '', '', '', '', ''],
      ['Molho antigo', 'Resfriado', 2, '', '', false],
    ] as Celula[][],
    Equipe: [['nome', 'ativo'], ['Ana', true]] as Celula[][],
    Config: [
      ['tipo', 'faixa_temperatura', 'dias_padrao'],
      ['Resfriado', '0 a 5 °C', 3],
      ['Temperatura ambiente', 'Temp. ambiente', ''],
    ] as Celula[][],
  }
}

describe('Code.gs — leitura', () => {
  it('devolve as três abas como objetos e pula linhas vazias', () => {
    const { get } = carregar(planilhaPadrao())
    const r = get()
    expect(r.ok).toBe(true)
    expect(r.itens).toEqual([
      { descricao: 'Frango desfiado', tipo_padrao: 'Resfriado', dias_resfriado: '', dias_congelado: 60, dias_ambiente: '', ativo: true },
      { descricao: 'Molho antigo', tipo_padrao: 'Resfriado', dias_resfriado: 2, dias_congelado: '', dias_ambiente: '', ativo: false },
    ])
    expect(r.equipe).toEqual([{ nome: 'Ana', ativo: true }])
    expect(r.config).toHaveLength(2)
  })

  it('aba faltando vira erro que o app deve tentar de novo (não descarta gravações)', () => {
    const abas = planilhaPadrao() as Record<string, Celula[][]>
    delete abas.Equipe
    const r = carregar(abas).get()
    expect(r).toMatchObject({ ok: false, erro: 'ABA_FALTANDO', tentarDeNovo: true })
  })
})

describe('Code.gs — gravação', () => {
  it('acrescenta item na ordem das colunas da aba', () => {
    const { post, abas } = carregar(planilhaPadrao())
    expect(post({ acao: 'addItem', descricao: '  Arroz   cozido ', tipo_padrao: 'resfriado' })).toEqual({ ok: true, duplicado: false })
    expect(abas.Itens.at(-1)).toEqual(['Arroz cozido', 'Resfriado', '', '', '', true])
  })

  it('não duplica nome igual sem acento e maiúscula (reenvio da fila offline)', () => {
    const { post, abas } = carregar(planilhaPadrao())
    expect(post({ acao: 'addItem', descricao: 'FRANGO DESFIADO', tipo_padrao: null })).toEqual({ ok: true, duplicado: true })
    expect(post({ acao: 'addMembro', nome: 'ána' })).toEqual({ ok: true, duplicado: true })
    expect(abas.Itens).toHaveLength(4)
    expect(abas.Equipe).toHaveLength(2)
  })

  it('acrescenta membro da equipe', () => {
    const { post, abas } = carregar(planilhaPadrao())
    expect(post({ acao: 'addMembro', nome: 'Bruno' })).toEqual({ ok: true, duplicado: false })
    expect(abas.Equipe.at(-1)).toEqual(['Bruno', true])
  })

  it('texto que viraria fórmula é guardado como texto', () => {
    const { post, abas } = carregar(planilhaPadrao())
    post({ acao: 'addItem', descricao: '=HYPERLINK("x")', tipo_padrao: null })
    expect(abas.Itens.at(-1)?.[0]).toBe('\'=HYPERLINK("x")')
  })

  it('pedido inválido é recusado de vez; planilha ocupada pede para tentar de novo', () => {
    expect(carregar(planilhaPadrao()).post('{quebrado')).toMatchObject({ ok: false, erro: 'JSON_INVALIDO', tentarDeNovo: false })
    expect(carregar(planilhaPadrao()).post({ acao: 'addItem', descricao: '   ' })).toMatchObject({ ok: false, tentarDeNovo: false })
    expect(carregar(planilhaPadrao()).post({ acao: 'addItem', descricao: 'X', tipo_padrao: 'quente' })).toMatchObject({
      ok: false,
      erro: 'TIPO_INVALIDO',
      tentarDeNovo: false,
    })
    expect(carregar(planilhaPadrao(), { travaLivre: false }).post({ acao: 'addMembro', nome: 'Carla' })).toMatchObject({
      ok: false,
      erro: 'OCUPADO',
      tentarDeNovo: true,
    })
  })
})
