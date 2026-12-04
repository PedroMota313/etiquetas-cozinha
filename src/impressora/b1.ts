/**
 * Adaptador da NIIMBOT B1 sobre a @mmote/niimbluelib 0.49.1 (versão travada: a 0.50 muda a API).
 *
 * O fluxo de impressão segue o exemplo oficial da biblioteca (example/main.js da 0.49.1) e o niim.blue:
 *   newPrintTask → printInit → printPage(imagem, cópias) → waitForPageFinished → waitForFinished → printEnd.
 *
 * Regras que vieram da pesquisa sobre a biblioteca:
 *   - A densidade padrão da biblioteca é 2; a B1 usa 1–5 com padrão 3, então sempre passamos explicitamente.
 *   - As cópias vão no `quantity` do printPage e `totalPages` precisa ser igual ao total de cópias.
 *   - waitForFinished não tem tempo máximo: usamos um vigia próprio.
 *   - A bateria da B1 vem como nível 0–4 em algumas respostas: normalizamos para 0–100.
 *   - Escolhemos o dispositivo com requestDevice (mesmos filtros da biblioteca) e passamos como
 *     `authorizedDevice`; assim guardamos o aparelho e reconectamos sem abrir a lista do Chrome de novo.
 */
import {
  LabelType,
  PageColorType,
  modelsLibrary,
  type EncodedImage,
  type NiimbotBluetoothClient,
  type PrintDirection,
  type PrintOptions,
  type PrintTaskName,
} from '@mmote/niimbluelib'
import { ErroImpressora, mensagemSemSuporte, traduzirErro } from './erros'

export type Fase = 'desconectada' | 'conectando' | 'conectada' | 'imprimindo'

export interface EstadoImpressora {
  fase: Fase
  /** O navegador tem Bluetooth para sites. */
  suportado: boolean
  /** Já escolhida nesta sessão: reconecta sem a lista de dispositivos do Chrome. */
  conhecida: boolean
  nome?: string
  /** 0–100 (a B1 informa em degraus de 25). */
  bateria?: number
  tampaFechada?: boolean
  papel?: boolean
  rolo?: { chip: boolean; usadas: number; total: number }
  progresso?: { pagina: number; total: number }
  /** Mensagem sobre a última desconexão (ex.: liberada por falta de uso, conexão caiu). */
  aviso?: string
}

/** Só a parte do cliente da biblioteca que o app usa (permite testar com um cliente falso). */
export type ClienteB1 = Pick<
  NiimbotBluetoothClient,
  | 'connect'
  | 'disconnect'
  | 'isConnected'
  | 'on'
  | 'getModelMetadata'
  | 'getPrintTaskType'
  | 'getRfidInfo'
  | 'getPrinterInfo'
  | 'stopHeartbeat'
  | 'startHeartbeat'
  | 'getServiceUuidFilter'
  | 'protocol'
>

export interface Dependencias {
  criarCliente: () => ClienteB1
  /** navigator.bluetooth, ou undefined se o navegador não tem. */
  bluetooth: () => Bluetooth | undefined
  /** Converte o canvas (já em preto e branco) para o formato da impressora. */
  codificar: (canvas: HTMLCanvasElement, direcao: PrintDirection) => EncodedImage
  ambiente: () => { userAgent: string; toquesMaximos: number; seguro: boolean }
}

export const MAX_COPIAS = 20
const LARGURA_CABECA_PADRAO = 384
/** Tempo máximo para conectar (o Android sozinho pode levar ~1,5 min para desistir). */
export const TEMPO_MAXIMO_CONEXAO = 15_000
const MENSAGEM_SEM_RESPOSTA_AO_CONECTAR =
  'A impressora não respondeu em 15 segundos. Ela pode estar desligada, longe, ou conectada a outro celular (nele, toque em “Liberar impressora”) ou ao app da Niimbot (feche-o). Confira também se o Bluetooth do celular está ligado.'

/** Tempo máximo esperando a impressora terminar (além disso, avisamos para conferir as etiquetas). */
export function tempoMaximoDaImpressao(copias: number): number {
  return 30_000 + copias * 4_000
}

/** A B1 às vezes manda a bateria como nível 0–4 (sem converter): normaliza para 0–100. */
export function normalizarBateria(valor: number | undefined): number | undefined {
  if (valor === undefined || !Number.isFinite(valor)) return undefined
  if (valor <= 4) return valor * 25
  return Math.min(100, Math.max(0, valor))
}

export class ImpressoraB1 {
  private readonly deps: Dependencias
  private readonly cliente: ClienteB1
  private dispositivo: BluetoothDevice | undefined
  private estado: EstadoImpressora
  private readonly ouvintes = new Set<() => void>()
  private timerLiberar: ReturnType<typeof setTimeout> | undefined
  private minutosParaLiberar = 3
  /** Motivo a mostrar quando chegar o evento de desconexão que nós mesmos pedimos. */
  private motivoDesconexao: string | undefined

  constructor(deps: Dependencias) {
    this.deps = deps
    this.cliente = deps.criarCliente()
    this.estado = { fase: 'desconectada', suportado: deps.bluetooth() !== undefined, conhecida: false }

    this.cliente.on('connect', (e) => {
      this.motivoDesconexao = undefined
      this.publicar({
        fase: 'conectada',
        nome: e.info.deviceName ?? this.estado.nome,
        bateria: normalizarBateria(this.cliente.getPrinterInfo().batteryPercents),
        aviso: undefined,
      })
      this.reiniciarTimerLiberar()
    })
    this.cliente.on('rfidinfofetched', (e) => {
      const r = e.info.labelRfidInfo
      this.publicar({ rolo: r ? { chip: r.tagPresent, usadas: r.usedPaper, total: r.allPaper } : undefined })
    })
    this.cliente.on('heartbeat', (e) => {
      this.publicar({
        bateria: normalizarBateria(e.data.batteryPercents ?? this.cliente.getPrinterInfo().batteryPercents),
        tampaFechada: e.data.lidClosed,
        papel: e.data.paperInserted,
      })
    })
    this.cliente.on('printprogress', (e) => {
      this.publicar({ progresso: { pagina: Math.min(e.page, e.pagesTotal), total: e.pagesTotal } })
    })
    this.cliente.on('disconnect', () => {
      this.cancelarTimerLiberar()
      const aviso =
        this.motivoDesconexao ?? 'A conexão com a impressora caiu (B1 desligada, longe, ou Bluetooth do celular desligado).'
      this.motivoDesconexao = undefined
      // Durante "conectando" ou "imprimindo", quem decide a fase final é quem está esperando (conexão ou impressão).
      const fase = this.estado.fase === 'conectando' || this.estado.fase === 'imprimindo' ? this.estado.fase : 'desconectada'
      this.publicar({
        fase,
        bateria: undefined,
        tampaFechada: undefined,
        papel: undefined,
        progresso: undefined,
        aviso,
      })
    })
  }

  // ---------- Estado observável (para useSyncExternalStore) ----------

  readonly assinar = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte)
    return () => {
      this.ouvintes.delete(ouvinte)
    }
  }

  readonly obterEstado = (): EstadoImpressora => this.estado

  private publicar(parcial: Partial<EstadoImpressora>): void {
    this.estado = { ...this.estado, ...parcial }
    for (const ouvinte of this.ouvintes) ouvinte()
  }

  estaConectada(): boolean {
    return this.cliente.isConnected()
  }

  // ---------- Conexão ----------

  private erroSemSuporte(): ErroImpressora {
    const { userAgent, toquesMaximos, seguro } = this.deps.ambiente()
    if (!seguro) {
      return new ErroImpressora('O Bluetooth só funciona com endereço https:// (ou em localhost no computador).', 'sem-https')
    }
    return new ErroImpressora(mensagemSemSuporte(userAgent, toquesMaximos), 'sem-suporte')
  }

  /** Os mesmos filtros que a biblioteca usa: inicial do nome de cada modelo NIIMBOT + o serviço Bluetooth dela. */
  private filtros(): BluetoothLEScanFilter[] {
    const iniciais = [...new Set(modelsLibrary.map((m) => m.model[0]))]
    return [...iniciais.map((letra) => ({ namePrefix: letra })), { services: this.cliente.getServiceUuidFilter() }]
  }

  /**
   * Abre a lista de dispositivos do Chrome e conecta na impressora escolhida.
   * Precisa ser chamada direto de um toque (o Chrome exige isso para abrir a lista).
   */
  async conectar(): Promise<void> {
    const bluetooth = this.deps.bluetooth()
    if (bluetooth === undefined) throw this.erroSemSuporte()
    this.verificarLivre()
    let dispositivo: BluetoothDevice
    try {
      dispositivo = await bluetooth.requestDevice({ filters: this.filtros() })
    } catch (e) {
      throw traduzirErro(e)
    }
    // Só fica guardado se conectar: um aparelho errado escolhido na lista não "gruda" no app.
    await this.conectarDispositivo(dispositivo)
  }

  /** Reconecta, sem a lista do Chrome, na impressora já escolhida nesta sessão. Devolve false se não há uma. */
  async reconectar(): Promise<boolean> {
    if (this.cliente.isConnected()) return true
    if (this.dispositivo === undefined) return false
    this.verificarLivre()
    await this.conectarDispositivo(this.dispositivo)
    return true
  }

  /**
   * Deixa a impressora pronta: já conectada → nada; já escolhida → reconecta sozinho; senão → abre a lista.
   * Chame direto do toque no botão, antes de qualquer outra espera.
   */
  async garantirConexao(): Promise<void> {
    if (this.cliente.isConnected()) return
    if (this.dispositivo !== undefined) {
      await this.reconectar()
      return
    }
    await this.conectar()
  }

  private verificarLivre(): void {
    if (this.estado.fase === 'imprimindo') throw new ErroImpressora('Espere a impressão em andamento terminar.', 'ocupada')
    if (this.estado.fase === 'conectando') throw new ErroImpressora('Conectando à impressora… espere um instante.', 'ocupada')
  }

  private async conectarDispositivo(dispositivo: BluetoothDevice): Promise<void> {
    this.publicar({ fase: 'conectando', nome: dispositivo.name ?? this.estado.nome, aviso: undefined })
    let abandonada = false
    let prazo: ReturnType<typeof setTimeout> | undefined
    const conexao = this.cliente.connect({ authorizedDevice: dispositivo })
    // Se a tentativa abandonada por tempo conseguir conectar depois, solta de novo (o usuário já viu o erro).
    conexao.then(
      () => {
        if (abandonada) void this.cliente.disconnect().catch(() => undefined)
      },
      () => undefined,
    )
    try {
      // No Android, conectar numa B1 desligada ou presa a outro celular só falha depois de ~30 s por tentativa
      // (e a biblioteca tenta 3 vezes). Não deixamos a tela presa em "Conectando…" tanto tempo.
      await Promise.race([
        conexao,
        new Promise<never>((_, rejeitar) => {
          prazo = setTimeout(() => rejeitar(new ErroImpressora(MENSAGEM_SEM_RESPOSTA_AO_CONECTAR, 'fora-de-alcance')), TEMPO_MAXIMO_CONEXAO)
        }),
      ])
      this.dispositivo = dispositivo
      this.publicar({ conhecida: true })
    } catch (e) {
      abandonada = true
      // NotFoundError aqui (e não na lista) = o aparelho não tem o serviço Bluetooth da NIIMBOT.
      const erro =
        e instanceof DOMException && e.name === 'NotFoundError'
          ? new ErroImpressora('O aparelho escolhido não é uma impressora NIIMBOT. Toque de novo e escolha na lista o nome que começa com B1.', 'nao-e-niimbot')
          : traduzirErro(e)
      this.motivoDesconexao = erro.message
      // Fecha também o link GATT: se a falha foi no meio da configuração, a biblioteca não fecha e a B1 ficaria presa.
      try {
        dispositivo.gatt?.disconnect()
      } catch {
        // nada aberto
      }
      try {
        await this.cliente.disconnect()
      } catch {
        // já estava desconectada
      }
      this.publicar({ fase: 'desconectada', aviso: erro.message, conhecida: this.dispositivo !== undefined })
      throw erro
    } finally {
      clearTimeout(prazo)
    }
  }

  /** Solta a impressora para outro celular poder conectar. */
  async liberar(motivo = 'Impressora liberada. Outro celular já pode conectar.'): Promise<void> {
    if (this.estado.fase === 'imprimindo') throw new ErroImpressora('Espere a impressão terminar para liberar a impressora.', 'ocupada')
    this.cancelarTimerLiberar()
    this.motivoDesconexao = motivo
    await this.cliente.disconnect()
    this.publicar({ fase: 'desconectada', bateria: undefined, tampaFechada: undefined, papel: undefined, aviso: motivo })
  }

  /** Minutos sem imprimir até soltar a impressora sozinho (0 = nunca). */
  definirMinutosParaLiberar(minutos: number): void {
    this.minutosParaLiberar = Number.isFinite(minutos) && minutos > 0 ? minutos : 0
    this.reiniciarTimerLiberar()
  }

  private reiniciarTimerLiberar(): void {
    this.cancelarTimerLiberar()
    if (this.minutosParaLiberar <= 0 || !this.cliente.isConnected()) return
    const minutos = this.minutosParaLiberar
    this.timerLiberar = setTimeout(() => {
      if (this.estado.fase !== 'conectada') return
      const texto = minutos === 1 ? '1 minuto' : `${minutos} minutos`
      void this.liberar(`Impressora liberada após ${texto} sem uso. Ao imprimir, ela reconecta sozinha.`).catch(() => undefined)
    }, minutos * 60_000)
  }

  private cancelarTimerLiberar(): void {
    clearTimeout(this.timerLiberar)
    this.timerLiberar = undefined
  }

  // ---------- Impressão ----------

  /**
   * Imprime `copias` etiquetas iguais numa única tarefa.
   * Se a conexão caiu, reconecta sozinho na impressora já escolhida; se nunca foi escolhida, pede para conectar.
   */
  async imprimir(canvas: HTMLCanvasElement, copias: number, densidade: number): Promise<void> {
    if (this.estado.fase === 'imprimindo') throw new ErroImpressora('Já existe uma impressão em andamento neste celular.', 'ocupada')
    if (!Number.isInteger(copias) || copias < 1 || copias > MAX_COPIAS) {
      throw new ErroImpressora(`Quantidade de cópias inválida (de 1 a ${MAX_COPIAS}).`, 'desconhecido')
    }
    if (!this.cliente.isConnected()) {
      const reconectou = await this.reconectar()
      if (!reconectou) throw new ErroImpressora('Impressora desconectada. Toque em “Conectar impressora”.', 'desconectada')
    }

    const modelo = this.cliente.getModelMetadata()
    const largura = modelo?.printheadPixels ?? LARGURA_CABECA_PADRAO
    if (canvas.width > largura) {
      throw new ErroImpressora(
        `A etiqueta (${canvas.width} pontos) é mais larga que a impressora (${largura} pontos). Ajuste a largura em Configurações.`,
        'impressora',
      )
    }
    const tarefa: PrintTaskName = this.cliente.getPrintTaskType() ?? 'B1'
    const tipoRolo = this.cliente.getRfidInfo().labelRfidInfo?.consumablesType
    const densidadeMin = modelo?.densityMin ?? 1
    const densidadeMax = modelo?.densityMax ?? 5
    const opcoes: Partial<PrintOptions> = {
      totalPages: copias,
      density: Math.min(densidadeMax, Math.max(densidadeMin, Math.round(densidade))),
      labelType: tipoRolo !== undefined && tipoRolo !== LabelType.Invalid ? tipoRolo : LabelType.WithGaps,
      pageColor: PageColorType.SingleColor,
      statusPollIntervalMs: 100,
      statusTimeoutMs: 8_000,
    }
    const imagem = this.deps.codificar(canvas, modelo?.printDirection ?? 'top')

    this.cancelarTimerLiberar()
    this.publicar({ fase: 'imprimindo', progresso: { pagina: 0, total: copias }, aviso: undefined })
    this.cliente.stopHeartbeat() // como o niim.blue: sem heartbeat durante a impressão
    const tarefaImpressao = this.cliente.protocol.newPrintTask(tarefa, opcoes)
    let vigia: ReturnType<typeof setTimeout> | undefined

    try {
      await tarefaImpressao.printInit()
      await tarefaImpressao.printPage(imagem, copias)
      await tarefaImpressao.waitForPageFinished()
      await Promise.race([
        tarefaImpressao.waitForFinished(),
        new Promise<never>((_, rejeitar) => {
          vigia = setTimeout(() => {
            this.cliente.protocol.cancelStatusPoll()
            this.cliente.protocol.setDefaultPacketTimeout()
            rejeitar(new ErroImpressora('A impressora demorou demais para terminar. Confira se as etiquetas saíram e se há papel.', 'demorou'))
          }, tempoMaximoDaImpressao(copias))
        }),
      ])
    } catch (e) {
      let erro = traduzirErro(e)
      if (erro.codigo === 'demorou') {
        // A biblioteca deixa consultas de status na fila (8 s cada); esperar por elas travaria o app por minutos.
        // Desconectar faz a fila falhar na hora e libera a impressora; ela reconecta sozinha na próxima impressão.
        this.motivoDesconexao = 'A impressora parou de responder e foi desconectada. Se continuar assim, desligue e ligue a B1.'
        try {
          await this.cliente.disconnect()
        } catch {
          // já caiu
        }
      } else if (!this.cliente.isConnected()) {
        erro = new ErroImpressora(
          'A conexão com a impressora caiu durante a impressão. Confira se a etiqueta saiu e toque em Imprimir de novo.',
          'desconectada',
        )
      }
      throw erro
    } finally {
      clearTimeout(vigia)
      if (this.cliente.isConnected()) {
        try {
          await tarefaImpressao.printEnd()
        } catch {
          // a impressora já encerrou a tarefa ou a conexão caiu agora; nada a fazer
        }
      }
      if (this.cliente.isConnected()) {
        this.cliente.startHeartbeat()
        this.publicar({ fase: 'conectada', progresso: undefined })
        this.reiniciarTimerLiberar()
      } else {
        this.publicar({ fase: 'desconectada', progresso: undefined })
      }
    }
  }
}
