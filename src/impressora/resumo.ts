import type { EstadoImpressora } from './b1'

/** Texto curto do estado da impressora (cabeçalho e barra de impressão). */
export function resumoImpressora(e: EstadoImpressora): { texto: string; tom: 'ok' | 'alerta' | 'neutro' } {
  if (!e.suportado) return { texto: 'Sem Bluetooth', tom: 'alerta' }
  switch (e.fase) {
    case 'imprimindo':
      return { texto: e.progresso && e.progresso.total > 1 ? `Imprimindo ${e.progresso.pagina}/${e.progresso.total}` : 'Imprimindo…', tom: 'ok' }
    case 'conectando':
      return { texto: 'Conectando…', tom: 'neutro' }
    case 'conectada': {
      if (e.tampaFechada === false) return { texto: 'Tampa aberta', tom: 'alerta' }
      if (e.papel === false) return { texto: 'Sem etiqueta', tom: 'alerta' }
      const bateria = e.bateria === undefined ? '' : ` · ${e.bateria}%`
      return { texto: `B1 conectada${bateria}`, tom: 'ok' }
    }
    default:
      return { texto: e.conhecida ? 'B1 desconectada' : 'Sem impressora', tom: 'neutro' }
  }
}
