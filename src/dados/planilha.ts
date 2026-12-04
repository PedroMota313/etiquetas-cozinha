/**
 * Conversa com o Apps Script publicado como Web App (apps-script/Code.gs).
 * Só GET e POST com corpo em texto puro: assim o navegador não faz o "preflight" de CORS,
 * que o Apps Script não sabe responder.
 */
import { limparEspacos, normalizar } from '../dominio/texto'
import { CONFIG_PADRAO, TIPOS, lerDias, paraAtivo, paraDias, paraTipo, type ConfigTipo, type Dados, type Item, type Membro, type Tipo } from '../dominio/tipos'

export type Gravacao = { acao: 'addItem'; descricao: string; tipo_padrao: Tipo | null } | { acao: 'addMembro'; nome: string }

export interface RespostaGravacao {
  ok?: boolean
  mensagem?: string
  /** false = o pedido em si é inválido e não adianta reenviar. */
  tentarDeNovo?: boolean
}

export interface ClientePlanilha {
  ler: (url: string) => Promise<Dados>
  enviar: (url: string, gravacao: Gravacao) => Promise<RespostaGravacao>
}

const URL_WEB_APP = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/

/** Endereço de Web App do Apps Script (termina em /exec). */
export function urlValida(url: string): boolean {
  return URL_WEB_APP.test(url.trim())
}

type Linha = Record<string, unknown>
const texto = (v: unknown) => limparEspacos(v === null || v === undefined ? '' : String(v))

/** O Code.gs põe em cada linha todas as colunas do cabeçalho; se falta uma, o cabeçalho foi mudado. */
function exigirColunas(aba: string, linhas: Linha[], colunas: string[]): void {
  if (linhas.length === 0) return
  const falta = colunas.find((c) => !(c in linhas[0]))
  if (falta) throw new Error(`A aba ${aba} está sem a coluna "${falta}" na linha 1. Confira os cabeçalhos da planilha.`)
}

/** Converte a resposta do doGet nas estruturas do app, validando o formato. */
export function converterDados(resposta: unknown): Dados {
  const r = (resposta ?? {}) as { ok?: unknown; mensagem?: unknown; itens?: unknown; equipe?: unknown; config?: unknown }
  if (r.ok !== true) throw new Error(typeof r.mensagem === 'string' ? r.mensagem : 'A planilha respondeu algo inesperado.')
  if (!Array.isArray(r.itens) || !Array.isArray(r.equipe) || !Array.isArray(r.config)) {
    throw new Error('A resposta da planilha está incompleta. Confira as abas Itens, Equipe e Config.')
  }
  const linhasConfig = r.config as Linha[]
  // Cabeçalho renomeado ("Descrição", "dias resfriado"): melhor recusar e manter a cópia anterior
  // do que apagar os itens ou trocar os prazos do item pelos do tipo.
  exigirColunas('Itens', r.itens as Linha[], ['descricao', 'dias_resfriado', 'dias_congelado', 'dias_ambiente'])
  exigirColunas('Equipe', r.equipe as Linha[], ['nome'])
  exigirColunas('Config', linhasConfig, ['tipo', 'dias_padrao'])

  const itens: Item[] = (r.itens as Linha[])
    .map((l) => ({
      descricao: texto(l.descricao),
      tipoPadrao: paraTipo(l.tipo_padrao),
      dias: { resfriado: lerDias(l.dias_resfriado), congelado: lerDias(l.dias_congelado), ambiente: lerDias(l.dias_ambiente) },
      ativo: paraAtivo(l.ativo),
    }))
    .filter((i) => i.descricao !== '')

  const equipe: Membro[] = (r.equipe as Linha[]).map((l) => ({ nome: texto(l.nome), ativo: paraAtivo(l.ativo) })).filter((m) => m.nome !== '')

  const config: ConfigTipo[] = TIPOS.map((tipo) => {
    const padrao = CONFIG_PADRAO.find((c) => c.tipo === tipo)!
    const linha = linhasConfig.find((l) => paraTipo(l.tipo) === tipo)
    // Tipo sem linha na aba Config: não inventa prazo; a validade passa a ser digitada.
    if (linha === undefined) return { ...padrao, diasPadrao: null }
    return { tipo, nome: texto(linha.tipo) || padrao.nome, faixaTemperatura: texto(linha.faixa_temperatura), diasPadrao: paraDias(linha.dias_padrao) }
  })

  return { itens, equipe, config }
}

/** Dados da planilha + gravações ainda na fila (para o item novo aparecer na hora, mesmo offline). */
export function mesclar(dados: Dados, fila: Gravacao[]): Dados {
  if (fila.length === 0) return dados
  const itens = [...dados.itens]
  const equipe = [...dados.equipe]
  for (const g of fila) {
    if (g.acao === 'addItem' && !itens.some((i) => normalizar(i.descricao) === normalizar(g.descricao))) {
      itens.push({ descricao: g.descricao, tipoPadrao: g.tipo_padrao, dias: { resfriado: null, congelado: null, ambiente: null }, ativo: true })
    }
    if (g.acao === 'addMembro' && !equipe.some((m) => normalizar(m.nome) === normalizar(g.nome))) {
      equipe.push({ nome: g.nome, ativo: true })
    }
  }
  return { ...dados, itens, equipe }
}

export interface ResultadoSincronizacao {
  /** Dados novos da planilha, ou null se não deu para ler. */
  dados: Dados | null
  /** Quantas gravações do começo da fila saíram dela (enviadas ou recusadas de vez). */
  enviadas: number
  /** As que a planilha aceitou (para o item não sumir do celular se a leitura logo depois falhar). */
  aceitas: Gravacao[]
  erro: string | null
  /** Gravações que a planilha recusou de vez (pedido inválido). */
  recusadas: string[]
}

/** Envia a fila na ordem e depois lê tudo. Para no primeiro problema que vale tentar de novo (sem perder nada). */
export async function sincronizar(url: string, fila: Gravacao[], cliente: ClientePlanilha): Promise<ResultadoSincronizacao> {
  let enviadas = 0
  const aceitas: Gravacao[] = []
  const recusadas: string[] = []
  try {
    for (const gravacao of fila) {
      const r = await cliente.enviar(url, gravacao)
      if (r.ok !== true && r.tentarDeNovo !== false) {
        return { dados: null, enviadas, aceitas, erro: r.mensagem ?? 'A planilha não aceitou a gravação agora. O app tenta de novo depois.', recusadas }
      }
      if (r.ok === true) aceitas.push(gravacao)
      else recusadas.push(`${gravacao.acao === 'addItem' ? gravacao.descricao : gravacao.nome}: ${r.mensagem ?? 'recusado'}`)
      enviadas++
    }
    return { dados: await cliente.ler(url), enviadas, aceitas, erro: null, recusadas }
  } catch (e) {
    return { dados: null, enviadas, aceitas, erro: e instanceof Error ? e.message : String(e), recusadas }
  }
}

// ---------- Cliente real (fetch) ----------

const TEMPO_MAXIMO_MS = 20_000

async function pedirJson(url: string, init?: RequestInit): Promise<unknown> {
  let resposta: Response
  try {
    resposta = await fetch(url, { ...init, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(TEMPO_MAXIMO_MS) })
  } catch {
    // Sem internet, ou o Web App não está com acesso "Qualquer pessoa" (o Google redireciona para o login e o navegador bloqueia).
    throw new Error(
      navigator.onLine
        ? 'Não deu para falar com a planilha. Confira a internet e se o Web App foi publicado com acesso “Qualquer pessoa”.'
        : 'Sem internet. Os dados guardados neste celular continuam valendo; o app sincroniza quando a conexão voltar.',
    )
  }
  if (!resposta.ok) throw new Error(`A planilha respondeu com erro (HTTP ${resposta.status}).`)
  try {
    return await resposta.json()
  } catch {
    throw new Error('A planilha não respondeu no formato esperado. Confira se a URL termina em /exec.')
  }
}

export const clientePlanilha: ClientePlanilha = {
  ler: async (url) => converterDados(await pedirJson(`${url.trim()}?acao=dados`)),
  // Corpo em texto (string): o navegador manda Content-Type text/plain, que não precisa de preflight.
  enviar: async (url, gravacao) => (await pedirJson(url.trim(), { method: 'POST', body: JSON.stringify(gravacao) })) as RespostaGravacao,
}
