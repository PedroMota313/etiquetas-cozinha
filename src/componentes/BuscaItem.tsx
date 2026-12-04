import { useId, useMemo, useRef, useState } from 'react'
import { buscarItens } from '../dominio/busca'
import type { Item } from '../dominio/tipos'

interface Props {
  valor: string
  itens: Item[]
  invalido: boolean
  onDigitar: (texto: string) => void
  onEscolher: (item: Item) => void
}

/** Campo de descrição com autocompletar a partir do cadastro; aceita texto livre. */
export function BuscaItem({ valor, itens, invalido, onDigitar, onEscolher }: Props) {
  const id = useId()
  const campo = useRef<HTMLInputElement>(null)
  const [aberto, setAberto] = useState(false)
  // -1 = nenhuma sugestão destacada (o texto digitado vale como está).
  const [destaque, setDestaque] = useState(-1)
  const sugestoes = useMemo(() => buscarItens(itens, valor), [itens, valor])
  const mostrar = aberto && sugestoes.length > 0

  const escolher = (item: Item) => {
    onEscolher(item)
    setAberto(false)
    campo.current?.blur() // fecha o teclado do celular para mostrar a prévia e o botão de imprimir
  }

  return (
    <div className="campo busca">
      <label htmlFor={id}>Item</label>
      <input
        ref={campo}
        id={id}
        type="search"
        className={invalido ? 'invalido' : undefined}
        value={valor}
        placeholder="Buscar ou digitar item"
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="done"
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={`${id}-lista`}
        onChange={(e) => {
          onDigitar(e.target.value)
          setAberto(true)
          setDestaque(-1)
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => {
          setAberto(false)
          setDestaque(-1)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            // "Concluir" do teclado do Android: só escolhe se a pessoa destacou uma sugestão com as setas;
            // senão mantém o texto livre e só fecha o teclado.
            e.preventDefault()
            const destacada = mostrar && destaque >= 0 ? sugestoes[destaque] : undefined
            if (destacada !== undefined) escolher(destacada)
            else {
              setAberto(false)
              campo.current?.blur()
            }
            return
          }
          if (!mostrar) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setDestaque((d) => Math.min(d + 1, sugestoes.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setDestaque((d) => Math.max(d - 1, 0))
          } else if (e.key === 'Escape') {
            setAberto(false)
          }
        }}
      />
      {mostrar && (
        <ul className="sugestoes" id={`${id}-lista`} role="listbox">
          {sugestoes.map((item, i) => (
            <li
              key={item.descricao}
              role="option"
              aria-selected={i === destaque}
              className={i === destaque ? 'destaque' : undefined}
              // mousedown (e não click) para escolher antes de o campo perder o foco
              onMouseDown={(e) => {
                e.preventDefault()
                escolher(item)
              }}
            >
              {item.descricao}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
