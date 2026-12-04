import { useState } from 'react'
import type { EstadoCadastro } from '../dados/cadastro'
import { urlValida } from '../dados/planilha'
import { agoraEmSaoPaulo, formatarDataHora } from '../dominio/datas'
import { PX_POR_MM, tamanhoEmPx } from '../etiqueta/desenhar'
import { CONFIGURACOES_PADRAO, URL_PLANILHA_PADRAO, type Configuracoes as Config } from '../preferencias'

interface Props {
  configuracoes: Config
  onMudar: (novas: Config) => void
  cadastro: EstadoCadastro
  onSincronizar: () => void
}

/**
 * Campo numérico que deixa a pessoa apagar e redigitar à vontade:
 * só grava valores dentro do limite e, ao sair do campo, volta para o último valor válido.
 */
function CampoNumero(props: { id: string; rotulo: string; valor: number; min: number; max: number; onMudar: (n: number) => void }) {
  const { id, rotulo, valor, min, max, onMudar } = props
  const [texto, setTexto] = useState(String(valor))
  const [valorAnterior, setValorAnterior] = useState(valor)
  if (valor !== valorAnterior) {
    setValorAnterior(valor)
    setTexto(String(valor))
  }
  const n = Number(texto.replace(',', '.'))
  const valido = texto.trim() !== '' && Number.isFinite(n) && n >= min && n <= max

  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className={valido ? undefined : 'invalido'}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          const novo = Number(e.target.value.replace(',', '.'))
          if (e.target.value.trim() !== '' && Number.isFinite(novo) && novo >= min && novo <= max) onMudar(novo)
        }}
        onBlur={() => setTexto(String(valor))}
      />
    </div>
  )
}

export function Configuracoes({ configuracoes, onMudar, cadastro, onSincronizar }: Props) {
  const url = configuracoes.urlPlanilha
  const ultima = cadastro.ultimaSincronizacao ? formatarDataHora(agoraEmSaoPaulo(new Date(cadastro.ultimaSincronizacao))) : null
  const px = tamanhoEmPx(configuracoes.larguraMm, configuracoes.alturaMm)
  const mm = (v: number) => (v / PX_POR_MM).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const ehPadrao =
    configuracoes.larguraMm === CONFIGURACOES_PADRAO.larguraMm && configuracoes.alturaMm === CONFIGURACOES_PADRAO.alturaMm

  return (
    <div className="tela">
      <h1>Configurações</h1>

      <section className="grupo">
        <h2>Planilha (Google Sheets)</h2>
        <div className="campo">
          <label htmlFor="url-planilha">URL do Apps Script (termina em /exec)</label>
          <input
            id="url-planilha"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://script.google.com/macros/s/…/exec"
            className={url !== '' && !urlValida(url) ? 'invalido' : undefined}
            value={url}
            onChange={(e) => onMudar({ ...configuracoes, urlPlanilha: e.target.value.trim() })}
          />
        </div>
        {url !== '' && !urlValida(url) && (
          <p className="dica dica-alerta">Endereço inválido: copie a “URL do app da Web” que o Apps Script mostra ao implantar (termina em /exec).</p>
        )}
        {url === '' && URL_PLANILHA_PADRAO !== '' && (
          <p className="dica">Usando a planilha que veio com o app. Cole outra URL aqui só se quiser trocar.</p>
        )}
        <button type="button" className="botao" disabled={!cadastro.temPlanilha || cadastro.sincronizando} onClick={onSincronizar}>
          {cadastro.sincronizando ? 'Sincronizando…' : 'Sincronizar agora'}
        </button>
        <p>Última sincronização: {ultima ?? 'nunca (usando dados de exemplo)'}</p>
        {cadastro.pendentes > 0 && (
          <p className="alerta">
            {cadastro.pendentes === 1 ? '1 cadastro novo esperando' : `${cadastro.pendentes} cadastros novos esperando`} para ir à planilha.
          </p>
        )}
        {cadastro.erro && <p className="cartao alerta">{cadastro.erro}</p>}
        <p className="dica">Sem internet, o app usa a última cópia guardada neste celular. Itens e nomes novos vão para a planilha quando a conexão voltar.</p>
      </section>

      <section className="grupo">
        <h2>Tamanho da etiqueta</h2>
        <div className="linha-campo">
          <CampoNumero
            id="largura"
            rotulo="Largura (mm)"
            valor={configuracoes.larguraMm}
            min={10}
            max={80}
            onMudar={(larguraMm) => onMudar({ ...configuracoes, larguraMm })}
          />
          <CampoNumero
            id="altura"
            rotulo="Altura (mm)"
            valor={configuracoes.alturaMm}
            min={10}
            max={120}
            onMudar={(alturaMm) => onMudar({ ...configuracoes, alturaMm })}
          />
        </div>
        <p className="dica">
          Área impressa: {mm(px.largura)} × {mm(px.altura)} mm ({px.largura} × {px.altura} pontos). A B1 imprime no máximo 48 mm de
          largura. Largura de 10 a 80 mm; altura de 10 a 120 mm.
        </p>
        {!ehPadrao && (
          <button
            type="button"
            className="botao secundario"
            onClick={() => onMudar({ ...configuracoes, larguraMm: CONFIGURACOES_PADRAO.larguraMm, alturaMm: CONFIGURACOES_PADRAO.alturaMm })}
          >
            Voltar para 50 × 30 mm
          </button>
        )}
      </section>

      <section className="grupo">
        <h2>Densidade de impressão</h2>
        <div className="botoes-densidade" role="group" aria-label="Densidade de impressão">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={`botao${configuracoes.densidade === n ? '' : ' secundario'}`}
              aria-pressed={configuracoes.densidade === n}
              onClick={() => onMudar({ ...configuracoes, densidade: n })}
            >
              {n}
            </button>
          ))}
        </div>
        <p className="dica">1 = mais claro, 5 = mais escuro. O padrão da B1 é 3. Escuro demais pode borrar letras pequenas.</p>
      </section>

      <section className="grupo">
        <h2>Soltar a impressora</h2>
        <div className="campo">
          <label htmlFor="liberar">Depois de quanto tempo sem imprimir</label>
          <select
            id="liberar"
            value={configuracoes.minutosParaLiberar}
            onChange={(e) => onMudar({ ...configuracoes, minutosParaLiberar: Number(e.target.value) })}
          >
            <option value={1}>1 minuto</option>
            <option value={3}>3 minutos</option>
            <option value={5}>5 minutos</option>
            <option value={10}>10 minutos</option>
            <option value={30}>30 minutos</option>
            <option value={0}>Nunca (este celular fica com a impressora)</option>
          </select>
        </div>
        <p className="dica">A B1 aceita um celular por vez. Soltar libera a impressora para outro celular; este reconecta sozinho ao imprimir.</p>
      </section>
    </div>
  )
}
