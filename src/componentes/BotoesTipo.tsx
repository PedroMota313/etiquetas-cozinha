import { TIPOS, configDoTipo, type ConfigTipo, type Tipo } from '../dominio/tipos'
import { faixaRepeteTipo } from '../etiqueta/layout'

interface Props {
  valor: Tipo | null
  config: ConfigTipo[]
  invalido: boolean
  onEscolher: (tipo: Tipo) => void
}

const ROTULO_CURTO: Record<Tipo, string> = {
  resfriado: 'Resfriado',
  congelado: 'Congelado',
  ambiente: 'Temp. ambiente',
}

/** Três botões grandes: Resfriado | Congelado | Temperatura ambiente. */
export function BotoesTipo({ valor, config, invalido, onEscolher }: Props) {
  return (
    <fieldset className={`campo tipos${invalido ? ' invalido' : ''}`}>
      <legend>Tipo</legend>
      <div className="botoes-tipo">
        {TIPOS.map((tipo) => {
          const c = configDoTipo(config, tipo)
          const ativo = valor === tipo
          return (
            <button
              key={tipo}
              type="button"
              className={`botao-tipo tipo-${tipo}${ativo ? ' ativo' : ''}`}
              aria-pressed={ativo}
              onClick={() => onEscolher(tipo)}
            >
              <span className="nome">{ROTULO_CURTO[tipo]}</span>
              {!faixaRepeteTipo(c.nome, c.faixaTemperatura) && <span className="faixa">{c.faixaTemperatura}</span>}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
