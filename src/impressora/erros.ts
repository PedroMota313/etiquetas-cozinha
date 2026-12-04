import { PrintError, PrinterErrorCode } from '@mmote/niimbluelib'

/** Erro já traduzido para mostrar a quem está na cozinha. */
export class ErroImpressora extends Error {
  /** Código curto para a interface decidir o que oferecer (ex.: botão "Conectar"). */
  readonly codigo: CodigoErro

  constructor(mensagem: string, codigo: CodigoErro) {
    super(mensagem)
    this.name = 'ErroImpressora'
    this.codigo = codigo
  }
}

export type CodigoErro =
  | 'sem-suporte'
  | 'sem-https'
  | 'bluetooth-desligado'
  | 'nenhuma-escolhida'
  | 'precisa-toque'
  | 'fora-de-alcance'
  | 'desconectada'
  | 'ocupada'
  | 'nao-e-niimbot'
  | 'sem-resposta'
  | 'impressora'
  | 'demorou'
  | 'desconhecido'

/** iPhone/iPad (inclusive iPad que se apresenta como Mac). */
export function ehAparelhoApple(userAgent: string, toquesMaximos: number): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && toquesMaximos > 1)
}

/** Navegador embutido de outro app (WhatsApp, Instagram, Facebook…), que costuma não ter Web Bluetooth. */
export function ehNavegadorEmbutido(userAgent: string): boolean {
  return /; wv\)|WhatsApp|Instagram|FBAN|FBAV|Line\//i.test(userAgent)
}

/** Mensagem para quando o navegador não oferece Web Bluetooth. */
export function mensagemSemSuporte(userAgent: string, toquesMaximos: number): string {
  if (ehAparelhoApple(userAgent, toquesMaximos)) {
    return 'iPhone e iPad não têm Bluetooth para sites. Use um celular Android com o Chrome, ou toque em “Baixar PNG” e imprima pelo app da Niimbot.'
  }
  if (ehNavegadorEmbutido(userAgent)) {
    return 'Este link abriu dentro de outro app, que não tem Bluetooth para sites. Abra o endereço no Chrome.'
  }
  return 'Este navegador não tem Bluetooth para sites. Abra o app no Chrome (Android ou computador).'
}

const MENSAGENS_DA_IMPRESSORA: Partial<Record<PrinterErrorCode, string>> = {
  [PrinterErrorCode.CoverOpen]: 'A tampa da impressora está aberta. Feche a tampa e imprima de novo.',
  [PrinterErrorCode.LackPaper]: 'Acabaram as etiquetas (ou o rolo não está encaixado). Coloque um rolo e imprima de novo.',
  [PrinterErrorCode.LowBattery]: 'Bateria da impressora fraca. Coloque a B1 para carregar.',
  [PrinterErrorCode.BatteryException]: 'Problema na bateria da impressora. Coloque a B1 para carregar e tente de novo.',
  [PrinterErrorCode.UserCancel]: 'A impressão foi cancelada na impressora.',
  [PrinterErrorCode.DataError]: 'A impressora recebeu dados com erro. Imprima de novo.',
  [PrinterErrorCode.Overheat]: 'A impressora esquentou demais. Espere alguns minutos e imprima de novo.',
  [PrinterErrorCode.PaperOutException]: 'A etiqueta não saiu direito. Confira o rolo e a saída do papel e imprima de novo.',
  [PrinterErrorCode.PrinterBusy]: 'A impressora está ocupada. Espere um pouco e imprima de novo.',
  [PrinterErrorCode.NoPrinterHead]: 'Problema na cabeça de impressão. Desligue e ligue a B1.',
  [PrinterErrorCode.TemperatureLow]: 'A impressora está fria demais para imprimir. Deixe-a em temperatura ambiente por alguns minutos.',
  [PrinterErrorCode.PrinterHeadLoose]: 'A cabeça de impressão está solta. Feche bem a tampa e imprima de novo.',
  [PrinterErrorCode.WrongPaper]: 'Rolo de etiqueta não reconhecido. Use rolo original NIIMBOT do tamanho certo.',
  [PrinterErrorCode.SetPaperFail]: 'A impressora não aceitou o tipo de etiqueta. Confira o rolo e imprima de novo.',
  [PrinterErrorCode.SetPrintDensityFail]: 'A impressora não aceitou a densidade. Volte a densidade para 3 em Configurações.',
  [PrinterErrorCode.ECheckPaper]: 'Confira o rolo de etiquetas e imprima de novo.',
  [PrinterErrorCode.CommunicationException]: 'Falha de comunicação com a impressora. Imprima de novo.',
  [PrinterErrorCode.Disconnect]: 'A impressora desconectou. Toque em Imprimir de novo.',
  [PrinterErrorCode.ReceiveDataTimeout]: 'A impressora demorou para receber a etiqueta. Aproxime o celular e imprima de novo.',
  [PrinterErrorCode.IllegalPage]: 'A impressora recusou a etiqueta. Confira o tamanho em Configurações.',
}

/** Converte qualquer erro da conexão ou da impressão numa mensagem clara em português. */
export function traduzirErro(e: unknown): ErroImpressora {
  if (e instanceof ErroImpressora) return e

  if (e instanceof PrintError) {
    const mensagem = MENSAGENS_DA_IMPRESSORA[e.reasonId as PrinterErrorCode]
    if (mensagem) return new ErroImpressora(mensagem, 'impressora')
    const nome = PrinterErrorCode[e.reasonId] as string | undefined
    return new ErroImpressora(`A impressora informou um erro (código ${e.reasonId}${nome ? `, ${nome}` : ''}). Desligue e ligue a B1 e tente de novo.`, 'impressora')
  }

  const nome = typeof e === 'object' && e !== null && 'name' in e ? String((e as { name: unknown }).name) : ''
  const mensagem = e instanceof Error ? e.message : String(e)

  // Erros do Web Bluetooth (DOMException). Os textos do Chrome não são padronizados: o nome decide, o texto só refina.
  if (nome === 'NotFoundError') {
    if (/adapter|not available|globally disabled/i.test(mensagem)) {
      return new ErroImpressora('O Bluetooth do celular está desligado. Ligue o Bluetooth (e a Localização) e tente de novo.', 'bluetooth-desligado')
    }
    return new ErroImpressora(
      'Nenhuma impressora escolhida. Se a B1 não apareceu na lista: confira se ela está ligada e perto, se o Bluetooth e a Localização do celular estão ligados, e se ela não está conectada a outro celular (nele, toque em “Liberar impressora”) ou ao app da Niimbot (feche-o).',
      'nenhuma-escolhida',
    )
  }
  if (nome === 'SecurityError') {
    return new ErroImpressora('O Chrome pediu um toque para usar o Bluetooth. Toque no botão de novo.', 'precisa-toque')
  }
  if (nome === 'NetworkError') {
    return new ErroImpressora(
      'Não deu para falar com a impressora. Confira se o Bluetooth do celular está ligado, se a B1 está ligada e perto, e se ela não está conectada a outro celular ou ao app da Niimbot. Se escolheu o aparelho errado, use “Escolher outra impressora” na aba Impressora.',
      'fora-de-alcance',
    )
  }
  if (nome === 'NotSupportedError' || nome === 'InvalidStateError') {
    return new ErroImpressora('O Bluetooth deste aparelho recusou a conexão. Desligue e ligue o Bluetooth do celular e tente de novo.', 'fora-de-alcance')
  }

  // Erros da biblioteca da impressora (mensagens fixas em inglês).
  if (/^Timeout waiting response/i.test(mensagem)) {
    return new ErroImpressora('A impressora não respondeu. Confira se a B1 está ligada e perto do celular e imprima de novo.', 'sem-resposta')
  }
  // A biblioteca pode perder o canal no meio de um envio e estourar um TypeError genérico.
  if (/Channel is closed|GATT Server is disconnected|writeValueWithoutResponse|Cannot read properties of undefined/i.test(mensagem)) {
    return new ErroImpressora('A conexão com a impressora caiu. Toque em Imprimir de novo para reconectar.', 'desconectada')
  }
  if (/Unable to perform initial negotiate|Unable to fetch printer info/i.test(mensagem)) {
    return new ErroImpressora('A impressora conectou, mas não respondeu. Desligue e ligue a B1 e conecte de novo.', 'sem-resposta')
  }
  if (/Suitable device characteristic not found|no Bluetooth Generic Attribute Profile/i.test(mensagem)) {
    return new ErroImpressora('O aparelho escolhido não parece ser uma impressora NIIMBOT. Conecte de novo e escolha a B1.', 'nao-e-niimbot')
  }

  return new ErroImpressora(`Erro na impressora: ${mensagem}`, 'desconhecido')
}
