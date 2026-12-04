import type { EstadoImpressora } from '../impressora/b1'
import { resumoImpressora } from '../impressora/resumo'

/** Selo do estado da impressora; tocar leva para a tela Impressora. */
export function SeloImpressora({ estado, onAbrir }: { estado: EstadoImpressora; onAbrir: () => void }) {
  const { texto, tom } = resumoImpressora(estado)
  return (
    <button type="button" className={`selo selo-${tom}`} onClick={onAbrir} aria-label={`Impressora: ${texto}. Abrir tela da impressora.`}>
      <span className="ponto" aria-hidden="true" />
      {texto}
    </button>
  )
}

/** Bateria em 4 barrinhas (a B1 informa em degraus de 25%). */
export function Bateria({ valor }: { valor: number | undefined }) {
  if (valor === undefined) return <span className="dica">Bateria: aguardando a impressora…</span>
  const barras = Math.round(valor / 25)
  return (
    <span className={`bateria${valor <= 25 ? ' fraca' : ''}`} role="img" aria-label={`Bateria ${valor}%`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={i <= barras ? 'cheia' : undefined} />
      ))}
      <strong>{valor}%</strong>
    </span>
  )
}
