import { ImageEncoder, NiimbotBluetoothClient, PageColorType } from '@mmote/niimbluelib'
import { useSyncExternalStore } from 'react'
import { ImpressoraB1, type EstadoImpressora } from './b1'

/** A impressora do app (uma por aba). */
export const impressora = new ImpressoraB1({
  criarCliente: () => new NiimbotBluetoothClient(),
  bluetooth: () => (typeof navigator !== 'undefined' && 'bluetooth' in navigator ? navigator.bluetooth : undefined),
  codificar: (canvas, direcao) => ImageEncoder.encodeCanvas(canvas, PageColorType.SingleColor, direcao),
  ambiente: () => ({
    userAgent: navigator.userAgent,
    toquesMaximos: navigator.maxTouchPoints ?? 0,
    seguro: window.isSecureContext,
  }),
})

/** Estado da impressora para as telas (atualiza sozinho). */
export function useImpressora(): EstadoImpressora {
  return useSyncExternalStore(impressora.assinar, impressora.obterEstado)
}
