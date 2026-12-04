/**
 * Layout da etiqueta, sem depender do canvas (testável).
 *
 * Base: 384 × 240 px = 48 × 30 mm impressos a 8 px/mm (a cabeça da B1 tem 384 pontos).
 * Outros tamanhos escalam proporcionalmente.
 *
 * Ordem, de cima para baixo:
 *   DESCRIÇÃO (negrito, até 2 linhas, fonte encolhe para caber)
 *   Manip.: dd/mm/aaaa hh:mm
 *   VALIDADE: dd/mm/aaaa (maior, negrito)
 *   ███ TIPO • FAIXA DE TEMPERATURA ███ (faixa preta, texto branco)
 *   Resp.: Nome
 */

import { normalizar } from '../dominio/texto'

export const LARGURA_BASE = 384
export const ALTURA_BASE = 240
/** A B1 não imprime a última linha de pixels (niimbluelib #29): reservamos 2 linhas em branco. */
export const LINHAS_EM_BRANCO_NO_RODAPE = 2
/** Altura das maiúsculas em relação ao tamanho da fonte (Roboto Condensed ≈ 0,711). */
const ALTURA_MAIUSCULA = 0.711
/** Entrelinha da descrição: folga para acento de maiúscula (Ã, É) não encostar na cedilha (Ç) de cima. */
const ALTURA_LINHA_DESCRICAO = 1.15

/** Mede a largura de um texto em px no tamanho e peso dados. */
export type Medir = (texto: string, tamanhoPx: number, negrito: boolean) => number

export interface ConteudoEtiqueta {
  descricao: string
  /** Nome do tipo, ex.: "Resfriado". */
  tipoNome: string
  /** Ex.: "0 a 5 °C". */
  faixaTemperatura: string
  /** Já formatada: "dd/mm/aaaa hh:mm". */
  manipulacao: string
  /** Já formatada: "dd/mm/aaaa". */
  validade: string
  responsavel: string
}

export type Operacao =
  | { tipo: 'texto'; texto: string; x: number; y: number; tamanho: number; negrito: boolean; cor: 'preto' | 'branco'; largura: number }
  | { tipo: 'retangulo'; x: number; y: number; largura: number; altura: number }

export interface Layout {
  largura: number
  altura: number
  operacoes: Operacao[]
  /** Caixas de cada bloco, na ordem de cima para baixo (para testes e depuração). */
  blocos: { nome: 'descricao' | 'manipulacao' | 'validade' | 'faixa' | 'responsavel'; topo: number; altura: number }[]
}

const RETICENCIAS = '…'

/** Pedaços entre os quais a linha pode quebrar: nos espaços e logo depois de "/" ou "-" no meio da palavra. */
function pedacos(texto: string): { texto: string; espacoAntes: boolean }[] {
  const resultado: { texto: string; espacoAntes: boolean }[] = []
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    palavra.split(/(?<=\S[/-])/).forEach((parte, i) => resultado.push({ texto: parte, espacoAntes: i === 0 }))
  }
  return resultado
}

/**
 * Quebra o texto em linhas que cabem na largura. Só corta uma palavra por letra quando ela sozinha
 * não cabe na linha; nesse caso avisa em `cortouPalavra`, para quem chamou tentar uma fonte menor.
 * Cada linha é um trecho contínuo do texto com espaços simples.
 */
export function quebrarDetalhado(
  texto: string,
  larguraMax: number,
  medir: (t: string) => number,
): { linhas: string[]; cortouPalavra: boolean } {
  const linhas: string[] = []
  let atual = ''
  let cortouPalavra = false
  for (const pedaco of pedacos(texto)) {
    const tentativa = atual === '' ? pedaco.texto : `${atual}${pedaco.espacoAntes ? ' ' : ''}${pedaco.texto}`
    if (medir(tentativa) <= larguraMax) {
      atual = tentativa
      continue
    }
    if (atual !== '') linhas.push(atual)
    // Pedaço sozinho maior que a linha: quebra por letra.
    let resto = pedaco.texto
    while (medir(resto) > larguraMax && resto.length > 1) {
      cortouPalavra = true
      let corte = resto.length - 1
      while (corte > 1 && medir(resto.slice(0, corte)) > larguraMax) corte--
      linhas.push(resto.slice(0, corte))
      resto = resto.slice(corte)
    }
    atual = resto
  }
  if (atual !== '') linhas.push(atual)
  return { linhas, cortouPalavra }
}

export function quebrarEmLinhas(texto: string, larguraMax: number, medir: (t: string) => number): string[] {
  return quebrarDetalhado(texto, larguraMax, medir).linhas
}

/** Corta o texto com "…" até caber na largura. */
export function cortarComReticencias(texto: string, larguraMax: number, medir: (t: string) => number): string {
  if (medir(texto) <= larguraMax) return texto
  let fim = texto.length
  while (fim > 0 && medir(texto.slice(0, fim).trimEnd() + RETICENCIAS) > larguraMax) fim--
  return texto.slice(0, fim).trimEnd() + RETICENCIAS
}

/** Uma linha é preferida a duas se a fonte dela for pelo menos este tanto da maior fonte possível. */
const PREFERENCIA_MENOS_LINHAS = 0.85

/**
 * Maior fonte (entre máx e mín) em que o texto cabe em até `maxLinhas`, preferindo menos linhas
 * quando a fonte fica quase do mesmo tamanho e preferindo nunca cortar palavra no meio.
 * Se nem a fonte mínima cabe, corta com "…".
 */
export function ajustarBloco(
  texto: string,
  opcoes: { larguraMax: number; alturaMax: number; maxLinhas: number; tamanhoMax: number; tamanhoMin: number; negrito: boolean },
  medir: Medir,
): { tamanho: number; linhas: string[] } {
  const { larguraMax, alturaMax, maxLinhas, tamanhoMax, tamanhoMin, negrito } = opcoes

  // Para cada limite de linhas (1, 2...), a maior fonte que cabe.
  const buscar = (aceitaCortarPalavra: boolean) => {
    const candidatos: { tamanho: number; linhas: string[] }[] = []
    for (let limite = 1; limite <= maxLinhas; limite++) {
      for (let tamanho = tamanhoMax; tamanho >= tamanhoMin; tamanho--) {
        const q = quebrarDetalhado(texto, larguraMax, (t) => medir(t, tamanho, negrito))
        if (
          (aceitaCortarPalavra || !q.cortouPalavra) &&
          q.linhas.length <= limite &&
          q.linhas.length * tamanho * ALTURA_LINHA_DESCRICAO <= alturaMax
        ) {
          candidatos.push({ tamanho, linhas: q.linhas })
          break
        }
      }
    }
    return candidatos
  }

  let candidatos = buscar(false)
  if (candidatos.length === 0) candidatos = buscar(true)
  if (candidatos.length > 0) {
    const maior = Math.max(...candidatos.map((c) => c.tamanho))
    return candidatos.find((c) => c.tamanho >= maior * PREFERENCIA_MENOS_LINHAS)!
  }

  // Não coube nem na fonte mínima: usa a mínima e corta a última linha com "…".
  const tamanho = Math.max(1, Math.min(tamanhoMin, Math.floor(alturaMax / (maxLinhas * ALTURA_LINHA_DESCRICAO))))
  const medirNoTamanho = (t: string) => medir(t, tamanho, negrito)
  const linhas = quebrarEmLinhas(texto, larguraMax, medirNoTamanho)
  if (linhas.length > maxLinhas) {
    // A última linha visível recebe todo o resto do texto (as linhas são trechos contínuos dele).
    const normalizado = texto.split(/\s+/).filter(Boolean).join(' ')
    let inicio = 0
    for (let i = 0; i < maxLinhas - 1; i++) inicio = normalizado.indexOf(linhas[i], inicio) + linhas[i].length
    const visiveis = linhas.slice(0, maxLinhas - 1)
    visiveis.push(cortarComReticencias(normalizado.slice(inicio).trim(), larguraMax, medirNoTamanho))
    return { tamanho, linhas: visiveis }
  }
  return { tamanho, linhas }
}

/** Maior fonte em que a linha cabe; abaixo do mínimo, corta com "…". */
export function ajustarLinha(
  texto: string,
  opcoes: { larguraMax: number; tamanhoMax: number; tamanhoMin: number; negrito: boolean },
  medir: Medir,
): { tamanho: number; texto: string } {
  const { larguraMax, tamanhoMax, tamanhoMin, negrito } = opcoes
  for (let tamanho = tamanhoMax; tamanho >= tamanhoMin; tamanho--) {
    if (medir(texto, tamanho, negrito) <= larguraMax) return { tamanho, texto }
  }
  return { tamanho: tamanhoMin, texto: cortarComReticencias(texto, larguraMax, (t) => medir(t, tamanhoMin, negrito)) }
}

/**
 * Texto da faixa preta: "RESFRIADO • 0 a 5 °C".
 * Se a faixa só repete o nome do tipo ("Temp. ambiente" em "Temperatura ambiente"), mostra só o tipo.
 */
export function textoDaFaixa(tipoNome: string, faixaTemperatura: string): string {
  const tipo = tipoNome.trim().toUpperCase()
  const faixa = faixaTemperatura.trim()
  return faixa === '' || faixaRepeteTipo(tipoNome, faixa) ? tipo : `${tipo} • ${faixa}`
}

/** A faixa só abrevia o nome do tipo? ("Temp. ambiente" em "Temperatura ambiente") */
export function faixaRepeteTipo(tipoNome: string, faixaTemperatura: string): boolean {
  const palavrasTipo = normalizar(tipoNome).split(/[^a-z0-9]+/).filter(Boolean)
  const palavrasFaixa = normalizar(faixaTemperatura).split(/[^a-z0-9]+/).filter(Boolean)
  return palavrasFaixa.length > 0 && palavrasFaixa.every((pf) => palavrasTipo.some((pt) => pt.startsWith(pf)))
}

/** Calcula onde cada elemento vai na etiqueta. */
export function calcularLayout(conteudo: ConteudoEtiqueta, largura: number, altura: number, medir: Medir): Layout {
  const s = Math.min(largura / LARGURA_BASE, altura / ALTURA_BASE)
  const px = (v: number) => Math.max(1, Math.round(v * s))

  const margemX = px(8)
  const larguraUtil = largura - 2 * margemX
  const topo = px(6)
  const rodape = px(4) + LINHAS_EM_BRANCO_NO_RODAPE
  const espaco = px(4)

  const alturaManip = px(26)
  const alturaValidade = px(38)
  const alturaFaixa = px(32)
  const espacoFaixa = px(3)
  const alturaResp = px(26)

  // Monta de baixo para cima; a descrição fica com o espaço que sobrar no alto.
  const topoResp = altura - rodape - alturaResp
  const topoFaixa = topoResp - espacoFaixa - alturaFaixa
  const topoValidade = topoFaixa - espaco - alturaValidade
  const topoManip = topoValidade - alturaManip
  const alturaDescricao = Math.max(1, topoManip - espaco - topo)

  const operacoes: Operacao[] = []
  const linhaDeBase = (topoLinha: number, alturaLinha: number, tamanho: number) =>
    Math.round(topoLinha + (alturaLinha + ALTURA_MAIUSCULA * tamanho) / 2)

  const texto = (t: string, x: number, y: number, tamanho: number, negrito: boolean, cor: 'preto' | 'branco') => {
    operacoes.push({ tipo: 'texto', texto: t, x, y, tamanho, negrito, cor, largura: medir(t, tamanho, negrito) })
  }

  // Descrição: até 2 linhas, centralizada na vertical dentro do espaço dela.
  const desc = ajustarBloco(
    conteudo.descricao.trim().toUpperCase(),
    { larguraMax: larguraUtil, alturaMax: alturaDescricao, maxLinhas: 2, tamanhoMax: px(48), tamanhoMin: px(18), negrito: true },
    medir,
  )
  const alturaLinhaDesc = desc.tamanho * ALTURA_LINHA_DESCRICAO
  const topoTextoDesc = topo + Math.max(0, (alturaDescricao - desc.linhas.length * alturaLinhaDesc) / 2)
  desc.linhas.forEach((linha, i) => {
    texto(linha, margemX, linhaDeBase(topoTextoDesc + i * alturaLinhaDesc, alturaLinhaDesc, desc.tamanho), desc.tamanho, true, 'preto')
  })

  const linhaSimples = (t: string, topoLinha: number, alturaLinha: number, tamanhoMax: number, negrito: boolean, cor: 'preto' | 'branco') => {
    const ajuste = ajustarLinha(t, { larguraMax: larguraUtil, tamanhoMax, tamanhoMin: Math.round(tamanhoMax * 0.6), negrito }, medir)
    texto(ajuste.texto, margemX, linhaDeBase(topoLinha, alturaLinha, ajuste.tamanho), ajuste.tamanho, negrito, cor)
  }

  linhaSimples(`Manip.: ${conteudo.manipulacao}`, topoManip, alturaManip, px(22), false, 'preto')
  linhaSimples(`VALIDADE: ${conteudo.validade}`, topoValidade, alturaValidade, px(34), true, 'preto')

  operacoes.push({ tipo: 'retangulo', x: 0, y: topoFaixa, largura, altura: alturaFaixa })
  linhaSimples(textoDaFaixa(conteudo.tipoNome, conteudo.faixaTemperatura), topoFaixa, alturaFaixa, px(22), true, 'branco')

  linhaSimples(`Resp.: ${conteudo.responsavel.trim()}`, topoResp, alturaResp, px(22), false, 'preto')

  return {
    largura,
    altura,
    operacoes,
    blocos: [
      { nome: 'descricao', topo, altura: alturaDescricao },
      { nome: 'manipulacao', topo: topoManip, altura: alturaManip },
      { nome: 'validade', topo: topoValidade, altura: alturaValidade },
      { nome: 'faixa', topo: topoFaixa, altura: alturaFaixa },
      { nome: 'responsavel', topo: topoResp, altura: alturaResp },
    ],
  }
}
