export const MIN_COPIAS = 1
export const MAX_COPIAS = 20

interface Props {
  valor: number
  onMudar: (copias: number) => void
}

/** Quantidade de cópias, de 1 a 20, com botões grandes. */
export function SeletorCopias({ valor, onMudar }: Props) {
  const mudar = (n: number) => onMudar(Math.min(MAX_COPIAS, Math.max(MIN_COPIAS, n)))
  return (
    <div className="campo">
      <span className="rotulo" id="rotulo-copias">
        Cópias
      </span>
      <div className="copias" role="group" aria-labelledby="rotulo-copias">
        <button type="button" className="botao passo" aria-label="Menos uma cópia" disabled={valor <= MIN_COPIAS} onClick={() => mudar(valor - 1)}>
          −
        </button>
        <output className="numero" aria-live="polite">
          {valor}
        </output>
        <button type="button" className="botao passo" aria-label="Mais uma cópia" disabled={valor >= MAX_COPIAS} onClick={() => mudar(valor + 1)}>
          +
        </button>
      </div>
    </div>
  )
}
