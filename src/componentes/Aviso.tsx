import type { AvisoAtual } from './useAviso'

export function Aviso({ aviso, onFechar }: { aviso: AvisoAtual | null; onFechar: () => void }) {
  if (aviso === null) return null
  return (
    <div className={`aviso aviso-${aviso.tipo}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'} onClick={onFechar}>
      {aviso.texto}
    </div>
  )
}
