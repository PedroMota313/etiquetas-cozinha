/**
 * Cadastro de itens e equipe com cópia offline.
 *
 * - A última versão lida da planilha fica guardada no aparelho (localStorage): o app abre e imprime sem internet.
 * - "Salvar no cadastro" e "Salvar na equipe" entram numa fila guardada no aparelho e aparecem na hora;
 *   a fila é enviada à planilha assim que der (ao abrir o app, ao voltar a internet, em "Sincronizar agora").
 * - O Apps Script ignora nomes repetidos, então reenviar a fila nunca duplica linhas.
 */
import { limparEspacos, normalizar } from '../dominio/texto'
import type { Dados, Item, Membro, Tipo } from '../dominio/tipos'
import { DADOS_EXEMPLO } from './exemplo'
import { mesclar, sincronizar, urlValida, type ClientePlanilha, type Gravacao } from './planilha'

type Armazenamento = Pick<Storage, 'getItem' | 'setItem'>

export interface EstadoCadastro {
  /** O que a planilha tinha na última leitura + o que ainda está na fila. */
  dados: Dados
  pendentes: number
  /** Data e hora (ISO) da última leitura bem-sucedida da planilha; null = ainda com dados de exemplo. */
  ultimaSincronizacao: string | null
  sincronizando: boolean
  erro: string | null
  temPlanilha: boolean
}

const CHAVE_DADOS = 'etiquetas.dados'
const CHAVE_FILA = 'etiquetas.fila'
const CHAVE_ULTIMA = 'etiquetas.ultimaSincronizacao'

function ler<T>(armazenamento: Armazenamento, chave: string, padrao: T, valido: (v: unknown) => boolean): T {
  try {
    const bruto = armazenamento.getItem(chave)
    if (bruto === null) return padrao
    const valor: unknown = JSON.parse(bruto)
    return valido(valor) ? (valor as T) : padrao
  } catch {
    return padrao
  }
}

const ehDados = (v: unknown) => {
  const d = v as Dados | null
  return !!d && Array.isArray(d.itens) && Array.isArray(d.equipe) && Array.isArray(d.config)
}

export class Cadastro {
  private readonly armazenamento: Armazenamento
  private readonly cliente: ClientePlanilha
  private servidor: Dados
  private fila: Gravacao[]
  private estado: EstadoCadastro
  private url = ''
  private rodando: Promise<void> | null = null
  private pedirDeNovo = false
  private readonly ouvintes = new Set<() => void>()

  constructor(armazenamento: Armazenamento, cliente: ClientePlanilha) {
    this.armazenamento = armazenamento
    this.cliente = cliente
    this.servidor = ler(armazenamento, CHAVE_DADOS, DADOS_EXEMPLO, ehDados)
    this.fila = ler<Gravacao[]>(armazenamento, CHAVE_FILA, [], Array.isArray)
    this.estado = {
      dados: mesclar(this.servidor, this.fila),
      pendentes: this.fila.length,
      ultimaSincronizacao: ler<string | null>(armazenamento, CHAVE_ULTIMA, null, (v) => typeof v === 'string'),
      sincronizando: false,
      erro: null,
      temPlanilha: false,
    }
  }

  readonly assinar = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte)
    return () => {
      this.ouvintes.delete(ouvinte)
    }
  }

  readonly obterEstado = (): EstadoCadastro => this.estado

  private publicar(parcial: Partial<EstadoCadastro> = {}): void {
    this.estado = { ...this.estado, ...parcial, dados: mesclar(this.servidor, this.fila), pendentes: this.fila.length }
    for (const ouvinte of this.ouvintes) ouvinte()
  }

  private gravar(chave: string, valor: unknown): void {
    try {
      this.armazenamento.setItem(chave, JSON.stringify(valor))
    } catch {
      // Armazenamento cheio ou bloqueado: segue só em memória.
    }
  }

  private enfileirar(gravacao: Gravacao): void {
    this.fila = [...this.fila, gravacao]
    this.gravar(CHAVE_FILA, this.fila)
    this.publicar()
    void this.sincronizar()
  }

  /** URL do Web App (vazia = sem planilha: usa só o que está no aparelho). */
  definirUrl(url: string): void {
    const limpa = url.trim()
    if (limpa === this.url) return
    this.url = limpa
    this.publicar({ temPlanilha: urlValida(limpa), erro: null })
    void this.sincronizar()
  }

  adicionarItem(descricao: string, tipoPadrao: Tipo | null): Item {
    const nome = limparEspacos(descricao)
    if (!this.jaCadastrado('addItem', nome)) this.enfileirar({ acao: 'addItem', descricao: nome, tipo_padrao: tipoPadrao })
    return this.estado.dados.itens.find((i) => normalizar(i.descricao) === normalizar(nome))!
  }

  adicionarMembro(nome: string): Membro {
    const limpo = limparEspacos(nome)
    if (!this.jaCadastrado('addMembro', limpo)) this.enfileirar({ acao: 'addMembro', nome: limpo })
    return this.estado.dados.equipe.find((m) => normalizar(m.nome) === normalizar(limpo))!
  }

  /** O nome já está na planilha (última leitura) ou na fila? Os dados de exemplo não contam: senão nunca iriam para a planilha. */
  private jaCadastrado(acao: Gravacao['acao'], nome: string): boolean {
    const alvo = normalizar(nome)
    const naFila = this.fila.some((g) => g.acao === acao && normalizar(g.acao === 'addItem' ? g.descricao : g.nome) === alvo)
    if (naFila || this.estado.ultimaSincronizacao === null) return naFila
    const nomes = acao === 'addItem' ? this.servidor.itens.map((i) => i.descricao) : this.servidor.equipe.map((m) => m.nome)
    return nomes.some((n) => normalizar(n) === alvo)
  }

  /** Envia a fila e lê a planilha. Se já está rodando, faz mais uma rodada no fim (para o que entrou no meio). */
  sincronizar(): Promise<void> {
    if (!urlValida(this.url)) return Promise.resolve()
    if (this.rodando) {
      this.pedirDeNovo = true
      return this.rodando
    }
    this.rodando = (async () => {
      do {
        this.pedirDeNovo = false
        await this.rodada()
      } while (this.pedirDeNovo && this.estado.erro === null)
    })().finally(() => {
      this.rodando = null
    })
    return this.rodando
  }

  private async rodada(): Promise<void> {
    const url = this.url
    this.publicar({ sincronizando: true })
    const r = await sincronizar(url, this.fila, this.cliente)
    // Só sai da fila o que foi processado; o que entrou durante a rodada continua lá (sempre no fim).
    if (r.enviadas > 0) {
      this.fila = this.fila.slice(r.enviadas)
      this.gravar(CHAVE_FILA, this.fila)
    }
    let ultimaSincronizacao = this.estado.ultimaSincronizacao
    if (r.dados !== null && url === this.url) {
      this.servidor = r.dados
      ultimaSincronizacao = new Date().toISOString()
      this.gravar(CHAVE_DADOS, r.dados)
      this.gravar(CHAVE_ULTIMA, ultimaSincronizacao)
    } else if (r.aceitas.length > 0) {
      // Gravou na planilha mas não conseguiu ler depois: mantém o que foi aceito na cópia do aparelho.
      this.servidor = mesclar(this.servidor, r.aceitas)
      this.gravar(CHAVE_DADOS, this.servidor)
    }
    const erro = r.erro ?? (r.recusadas.length > 0 ? `A planilha recusou: ${r.recusadas.join('; ')}` : null)
    this.publicar({ sincronizando: false, erro, ultimaSincronizacao })
  }
}
