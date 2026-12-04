import { useId, useState } from 'react'
import { normalizar } from '../dominio/texto'
import type { Membro } from '../dominio/tipos'

interface Props {
  valor: string
  equipe: Membro[]
  invalido: boolean
  onMudar: (nome: string) => void
  onSalvarNaEquipe: (nome: string) => void
}

const OUTRO = '__outro__'

/** Lista da equipe + opção de digitar outro nome (com "Salvar na equipe"). */
export function CampoResponsavel({ valor, equipe, invalido, onMudar, onSalvarNaEquipe }: Props) {
  const id = useId()
  const ativos = equipe.filter((m) => m.ativo)
  const daEquipe = ativos.find((m) => normalizar(m.nome) === normalizar(valor))
  const [digitando, setDigitando] = useState(valor !== '' && daEquipe === undefined)
  const outroAberto = digitando || (valor !== '' && daEquipe === undefined)

  return (
    <div className="campo">
      <label htmlFor={id}>Responsável</label>
      <select
        id={id}
        className={invalido && !outroAberto ? 'invalido' : undefined}
        value={outroAberto ? OUTRO : (daEquipe?.nome ?? '')}
        onChange={(e) => {
          if (e.target.value === OUTRO) {
            setDigitando(true)
            onMudar('')
          } else {
            setDigitando(false)
            onMudar(e.target.value)
          }
        }}
      >
        <option value="">Escolha…</option>
        {ativos.map((m) => (
          <option key={m.nome} value={m.nome}>
            {m.nome}
          </option>
        ))}
        <option value={OUTRO}>Outro nome…</option>
      </select>
      {outroAberto && (
        <div className="linha-outro">
          <input
            type="text"
            className={invalido ? 'invalido' : undefined}
            value={valor}
            placeholder="Nome do responsável"
            aria-label="Nome do responsável"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => onMudar(e.target.value)}
          />
          <button
            type="button"
            className="botao secundario"
            disabled={valor.trim() === ''}
            onClick={() => {
              onSalvarNaEquipe(valor)
              setDigitando(false)
            }}
          >
            Salvar na equipe
          </button>
        </div>
      )}
    </div>
  )
}
