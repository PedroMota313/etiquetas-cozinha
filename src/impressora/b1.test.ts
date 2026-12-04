import { LabelType, PageColorType, PrintError, PrinterErrorCode, type EncodedImage } from '@mmote/niimbluelib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImpressoraB1, normalizarBateria, tempoMaximoDaImpressao, type ClienteB1, type Dependencias } from './b1'
import { ErroImpressora, ehAparelhoApple, mensagemSemSuporte, traduzirErro } from './erros'

type Ouvinte = (evento: unknown) => void

/** Cliente falso que imita só o que o adaptador usa da @mmote/niimbluelib. */
class ClienteFalso {
  conectado = false
  chamadas: string[] = []
  opcoesTarefa: Record<string, unknown> | undefined
  nomeTarefa: string | undefined
  copiasNaPagina: number | undefined
  erroEm: 'printInit' | 'printPage' | 'waitForFinished' | 'connect' | undefined
  erro: unknown
  waitForFinishedNuncaTermina = false
  connectNuncaTermina = false
  /** Simula a B1 desligando no meio do envio da etiqueta. */
  caiNoPrintPage = false
  private ouvintes = new Map<string, Ouvinte[]>()

  on(evento: string, fn: Ouvinte) {
    this.ouvintes.set(evento, [...(this.ouvintes.get(evento) ?? []), fn])
    return this
  }

  emitir(evento: string, dados: unknown) {
    for (const fn of this.ouvintes.get(evento) ?? []) fn(dados)
  }

  async connect(opcoes?: { authorizedDevice?: BluetoothDevice }) {
    this.chamadas.push(`connect:${opcoes?.authorizedDevice?.name ?? 'sem-dispositivo'}`)
    if (this.connectNuncaTermina) await new Promise(() => undefined)
    if (this.erroEm === 'connect') throw this.erro
    this.conectado = true
    this.emitir('rfidinfofetched', { info: { labelRfidInfo: { tagPresent: true, usedPaper: 10, allPaper: 230, consumablesType: LabelType.WithGaps } } })
    this.emitir('connect', { info: { deviceName: opcoes?.authorizedDevice?.name, result: 1 } })
    return { deviceName: opcoes?.authorizedDevice?.name, result: 1 }
  }

  async disconnect() {
    this.chamadas.push('disconnect')
    if (this.conectado) {
      this.conectado = false
      this.emitir('disconnect', {})
    }
  }

  isConnected() {
    return this.conectado
  }

  getModelMetadata() {
    return { model: 'B1', id: [4096], dpi: 203, printDirection: 'top', printheadPixels: 384, paperTypes: [1, 2, 5], densityMin: 1, densityMax: 5, densityDefault: 3 }
  }

  getPrintTaskType() {
    return 'B1'
  }

  getRfidInfo() {
    return { labelRfidInfo: { tagPresent: true, usedPaper: 10, allPaper: 230, consumablesType: LabelType.WithGaps } }
  }

  getPrinterInfo() {
    return { batteryPercents: 3, settings: {} }
  }

  stopHeartbeat() {
    this.chamadas.push('stopHeartbeat')
  }

  startHeartbeat() {
    this.chamadas.push('startHeartbeat')
  }

  getServiceUuidFilter() {
    return ['e7810a71-73ae-499d-8c15-faa9aef0c3f2']
  }

  protocol = {
    newPrintTask: (nome: string, opcoes: Record<string, unknown>) => {
      this.chamadas.push('newPrintTask')
      this.nomeTarefa = nome
      this.opcoesTarefa = opcoes
      const falhar = (etapa: typeof this.erroEm) => {
        if (this.erroEm === etapa) throw this.erro
      }
      return {
        printInit: async () => {
          this.chamadas.push('printInit')
          falhar('printInit')
        },
        printPage: async (_imagem: EncodedImage, quantidade: number) => {
          this.chamadas.push('printPage')
          this.copiasNaPagina = quantidade
          if (this.caiNoPrintPage) {
            this.conectado = false
            this.emitir('disconnect', {})
            throw new TypeError("Cannot read properties of undefined (reading 'writeValueWithoutResponse')")
          }
          falhar('printPage')
        },
        waitForPageFinished: async () => {
          this.chamadas.push('waitForPageFinished')
        },
        waitForFinished: () => {
          this.chamadas.push('waitForFinished')
          if (this.waitForFinishedNuncaTermina) return new Promise<void>(() => undefined)
          if (this.erroEm === 'waitForFinished') return Promise.reject(this.erro)
          return Promise.resolve()
        },
        printEnd: async () => {
          this.chamadas.push('printEnd')
          return true
        },
      }
    },
    cancelStatusPoll: () => this.chamadas.push('cancelStatusPoll'),
    setDefaultPacketTimeout: () => this.chamadas.push('setDefaultPacketTimeout'),
  }
}

const gattDisconnect = vi.fn()
const dispositivo = { name: 'B1-H123456789', gatt: { disconnect: gattDisconnect } } as unknown as BluetoothDevice
const imagem = { pageColor: PageColorType.SingleColor, cols: 384, rows: 240, rowsData: [] } as EncodedImage
const canvas = (largura = 384) => ({ width: largura, height: 240 }) as HTMLCanvasElement

function montar(opcoes: { semBluetooth?: boolean; userAgent?: string } = {}) {
  gattDisconnect.mockClear()
  const cliente = new ClienteFalso()
  const requestDevice = vi.fn(async (_opcoes: RequestDeviceOptions) => dispositivo)
  const codificar = vi.fn((_c: HTMLCanvasElement, _d: string) => imagem)
  const deps: Dependencias = {
    criarCliente: () => cliente as unknown as ClienteB1,
    bluetooth: () => (opcoes.semBluetooth ? undefined : ({ requestDevice } as unknown as Bluetooth)),
    codificar,
    ambiente: () => ({ userAgent: opcoes.userAgent ?? 'Mozilla/5.0 (Linux; Android 14) Chrome/140', toquesMaximos: 5, seguro: true }),
  }
  const impressora = new ImpressoraB1(deps)
  return { impressora, cliente, requestDevice, codificar }
}

describe('conectar', () => {
  it('abre a lista do Chrome com os filtros da biblioteca e conecta no aparelho escolhido', async () => {
    const { impressora, cliente, requestDevice } = montar()
    await impressora.conectar()

    const pedido = requestDevice.mock.calls[0][0]
    const filtros = 'filters' in pedido ? pedido.filters : []
    expect(filtros).toContainEqual({ namePrefix: 'B' })
    expect(filtros).toContainEqual({ services: ['e7810a71-73ae-499d-8c15-faa9aef0c3f2'] })
    expect(cliente.chamadas).toContain('connect:B1-H123456789')

    const estado = impressora.obterEstado()
    expect(estado.fase).toBe('conectada')
    expect(estado.nome).toBe('B1-H123456789')
    expect(estado.conhecida).toBe(true)
    expect(estado.bateria).toBe(75) // nível 3 de 4
    expect(estado.rolo).toEqual({ chip: true, usadas: 10, total: 230 })
  })

  it('explica quando o navegador não tem Bluetooth (iPhone)', async () => {
    const { impressora } = montar({ semBluetooth: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })
    expect(impressora.obterEstado().suportado).toBe(false)
    await expect(impressora.conectar()).rejects.toMatchObject({ codigo: 'sem-suporte', message: expect.stringContaining('iPhone') })
  })

  it('traduz "nenhuma impressora escolhida" e "Bluetooth desligado"', async () => {
    const { impressora, requestDevice } = montar()
    requestDevice.mockRejectedValueOnce(new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'))
    await expect(impressora.conectar()).rejects.toMatchObject({ codigo: 'nenhuma-escolhida' })
    requestDevice.mockRejectedValueOnce(new DOMException('Bluetooth adapter not available.', 'NotFoundError'))
    await expect(impressora.conectar()).rejects.toMatchObject({ codigo: 'bluetooth-desligado' })
    expect(impressora.obterEstado().fase).toBe('desconectada')
  })

  it('impressora fora de alcance volta para desconectada com aviso', async () => {
    const { impressora, cliente } = montar()
    cliente.erroEm = 'connect'
    cliente.erro = new DOMException('GATT operation failed for unknown reason.', 'NetworkError')
    await expect(impressora.conectar()).rejects.toMatchObject({ codigo: 'fora-de-alcance' })
    const estado = impressora.obterEstado()
    expect(estado.fase).toBe('desconectada')
    expect(estado.aviso).toContain('Bluetooth do celular')
    expect(gattDisconnect).toHaveBeenCalled() // fecha o link para a B1 não ficar presa
  })

  it('aparelho errado escolhido na lista não fica guardado: o próximo toque abre a lista de novo', async () => {
    const { impressora, cliente, requestDevice } = montar()
    cliente.erroEm = 'connect'
    cliente.erro = new DOMException('No Services found in device.', 'NotFoundError')
    await expect(impressora.conectar()).rejects.toMatchObject({ codigo: 'nao-e-niimbot' })
    expect(impressora.obterEstado().conhecida).toBe(false)

    cliente.erroEm = undefined
    await impressora.garantirConexao()
    expect(requestDevice).toHaveBeenCalledTimes(2)
    expect(impressora.obterEstado().fase).toBe('conectada')
  })
})

describe('imprimir', () => {
  it('segue o fluxo oficial da biblioteca com as cópias numa única tarefa', async () => {
    const { impressora, cliente, codificar } = montar()
    await impressora.conectar()
    cliente.chamadas = []

    await impressora.imprimir(canvas(), 3, 3)

    expect(codificar).toHaveBeenCalledWith(expect.anything(), 'top')
    expect(cliente.nomeTarefa).toBe('B1')
    expect(cliente.opcoesTarefa).toEqual({
      totalPages: 3,
      density: 3,
      labelType: LabelType.WithGaps,
      pageColor: PageColorType.SingleColor,
      statusPollIntervalMs: 100,
      statusTimeoutMs: 8000,
    })
    expect(cliente.copiasNaPagina).toBe(3)
    expect(cliente.chamadas).toEqual([
      'stopHeartbeat',
      'newPrintTask',
      'printInit',
      'printPage',
      'waitForPageFinished',
      'waitForFinished',
      'printEnd',
      'startHeartbeat',
    ])
    expect(impressora.obterEstado().fase).toBe('conectada')
  })

  it('limita a densidade à faixa da B1 (1 a 5)', async () => {
    const { impressora, cliente } = montar()
    await impressora.conectar()
    await impressora.imprimir(canvas(), 1, 9)
    expect(cliente.opcoesTarefa?.density).toBe(5)
    await impressora.imprimir(canvas(), 1, 0)
    expect(cliente.opcoesTarefa?.density).toBe(1)
  })

  it('erro da impressora vira mensagem em português e a tarefa é encerrada mesmo assim', async () => {
    const { impressora, cliente } = montar()
    await impressora.conectar()
    cliente.chamadas = []
    cliente.erroEm = 'waitForFinished'
    cliente.erro = new PrintError('Print error (CoverOpen)', PrinterErrorCode.CoverOpen)

    await expect(impressora.imprimir(canvas(), 2, 3)).rejects.toMatchObject({ codigo: 'impressora', message: expect.stringContaining('tampa') })
    expect(cliente.chamadas).toContain('printEnd')
    expect(cliente.chamadas.at(-1)).toBe('startHeartbeat')
    expect(impressora.obterEstado().fase).toBe('conectada')
  })

  it('não imprime sem conexão e sem impressora escolhida (não abre a lista sozinho)', async () => {
    const { impressora, requestDevice } = montar()
    await expect(impressora.imprimir(canvas(), 1, 3)).rejects.toMatchObject({ codigo: 'desconectada' })
    expect(requestDevice).not.toHaveBeenCalled()
  })

  it('reconecta sozinho na impressora já escolhida, sem abrir a lista de novo', async () => {
    const { impressora, cliente, requestDevice } = montar()
    await impressora.conectar()
    await impressora.liberar()
    expect(impressora.obterEstado().fase).toBe('desconectada')

    await impressora.imprimir(canvas(), 1, 3)
    expect(requestDevice).toHaveBeenCalledTimes(1)
    expect(cliente.chamadas.filter((c) => c.startsWith('connect:'))).toEqual(['connect:B1-H123456789', 'connect:B1-H123456789'])
  })

  it('recusa etiqueta mais larga que a cabeça da B1', async () => {
    const { impressora } = montar()
    await impressora.conectar()
    await expect(impressora.imprimir(canvas(400), 1, 3)).rejects.toMatchObject({ message: expect.stringContaining('384') })
  })

  it.each([0, 21, 1.5])('recusa quantidade de cópias inválida (%s)', async (copias) => {
    const { impressora } = montar()
    await impressora.conectar()
    await expect(impressora.imprimir(canvas(), copias, 3)).rejects.toBeInstanceOf(ErroImpressora)
  })

  it('recusa uma segunda impressão enquanto a primeira não termina', async () => {
    const { impressora, cliente } = montar()
    await impressora.conectar()
    cliente.waitForFinishedNuncaTermina = true
    void impressora.imprimir(canvas(), 1, 3).catch(() => undefined)
    await vi.waitFor(() => expect(impressora.obterEstado().fase).toBe('imprimindo'))
    await expect(impressora.imprimir(canvas(), 1, 3)).rejects.toMatchObject({ codigo: 'ocupada' })
  })
})

describe('tempos', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('desiste se a impressora não termina, e para de consultar o status', async () => {
    const { impressora, cliente } = montar()
    await impressora.conectar()
    cliente.waitForFinishedNuncaTermina = true

    const resultado = impressora.imprimir(canvas(), 2, 3)
    const verificacao = expect(resultado).rejects.toMatchObject({ codigo: 'demorou' })
    await vi.advanceTimersByTimeAsync(tempoMaximoDaImpressao(2))
    await verificacao
    expect(cliente.chamadas).toContain('cancelStatusPoll')
    // Desconecta em vez de esperar o printEnd atrás da fila de consultas da biblioteca.
    expect(cliente.chamadas).toContain('disconnect')
    expect(cliente.chamadas).not.toContain('printEnd')
    expect(impressora.obterEstado()).toMatchObject({ fase: 'desconectada', aviso: expect.stringContaining('parou de responder') })
  })

  it('não fica preso em "Conectando…": desiste em 15 s e fecha a tentativa', async () => {
    const { impressora, cliente } = montar()
    cliente.connectNuncaTermina = true
    const resultado = impressora.conectar()
    const verificacao = expect(resultado).rejects.toMatchObject({ codigo: 'fora-de-alcance', message: expect.stringContaining('Liberar impressora') })
    await vi.advanceTimersByTimeAsync(14_000)
    expect(impressora.obterEstado().fase).toBe('conectando')
    await vi.advanceTimersByTimeAsync(1_000)
    await verificacao
    expect(gattDisconnect).toHaveBeenCalled()
    expect(impressora.obterEstado()).toMatchObject({ fase: 'desconectada', conhecida: false })
  })

  it('queda no meio do envio vira mensagem clara (e não um erro técnico em inglês)', async () => {
    vi.useRealTimers()
    const { impressora, cliente } = montar()
    await impressora.conectar()
    cliente.caiNoPrintPage = true
    await expect(impressora.imprimir(canvas(), 1, 3)).rejects.toMatchObject({
      codigo: 'desconectada',
      message: expect.stringContaining('caiu durante a impressão'),
    })
    expect(impressora.obterEstado().fase).toBe('desconectada')
  })

  it('solta a impressora depois dos minutos configurados sem imprimir', async () => {
    const { impressora, cliente } = montar()
    impressora.definirMinutosParaLiberar(3)
    await impressora.conectar()

    await vi.advanceTimersByTimeAsync(2 * 60_000)
    expect(cliente.isConnected()).toBe(true)

    await impressora.imprimir(canvas(), 1, 3) // imprimir reinicia a contagem
    await vi.advanceTimersByTimeAsync(2 * 60_000)
    expect(cliente.isConnected()).toBe(true)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(cliente.isConnected()).toBe(false)
    expect(impressora.obterEstado()).toMatchObject({ fase: 'desconectada', aviso: expect.stringContaining('3 minutos') })
  })

  it('com 0 minutos, nunca solta sozinho', async () => {
    const { impressora, cliente } = montar()
    impressora.definirMinutosParaLiberar(0)
    await impressora.conectar()
    await vi.advanceTimersByTimeAsync(60 * 60_000)
    expect(cliente.isConnected()).toBe(true)
  })
})

describe('normalizarBateria', () => {
  it('converte o nível 0–4 da B1 em porcentagem', () => {
    expect([0, 1, 2, 3, 4].map(normalizarBateria)).toEqual([0, 25, 50, 75, 100])
  })

  it('mantém porcentagens e ignora valores ausentes', () => {
    expect(normalizarBateria(80)).toBe(80)
    expect(normalizarBateria(undefined)).toBeUndefined()
  })
})

describe('traduzirErro', () => {
  it('sem papel e tempo esgotado', () => {
    expect(traduzirErro(new PrintError('x', PrinterErrorCode.LackPaper)).message).toContain('etiquetas')
    expect(traduzirErro(new Error('Timeout waiting response (waited for e4)')).codigo).toBe('sem-resposta')
    expect(traduzirErro(new Error('Channel is closed')).codigo).toBe('desconectada')
  })

  it('código desconhecido da impressora ainda explica o que fazer', () => {
    expect(traduzirErro(new PrintError('x', 99)).message).toContain('código 99')
  })

  it('reconhece iPhone, iPad e app embutido', () => {
    expect(ehAparelhoApple('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 5)).toBe(true)
    expect(ehAparelhoApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(ehAparelhoApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(mensagemSemSuporte('Mozilla/5.0 (Linux; Android 14; wv) WhatsApp', 5)).toContain('Chrome')
  })
})
