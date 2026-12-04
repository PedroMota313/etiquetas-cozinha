import { useState } from 'react'
import { Aviso } from '../componentes/Aviso'
import { Bateria } from '../componentes/StatusImpressora'
import { useAviso } from '../componentes/useAviso'
import { tamanhoEmPx } from '../etiqueta/desenhar'
import { carregarFontes } from '../etiqueta/fontes'
import { desenharEtiquetaDeTeste } from '../etiqueta/teste'
import { mensagemSemSuporte, traduzirErro } from '../impressora/erros'
import { impressora, useImpressora } from '../impressora/instancia'
import type { Configuracoes } from '../preferencias'

interface Props {
  configuracoes: Configuracoes
}

export function Impressora({ configuracoes }: Props) {
  const estado = useImpressora()
  const { aviso, mostrar, fechar } = useAviso()
  const [ocupado, setOcupado] = useState(false)

  /** Roda uma ação da impressora mostrando o erro em português. A ação começa já no toque (o Chrome exige). */
  const executar = async (acao: () => Promise<void>, sucesso?: string) => {
    if (ocupado) return
    setOcupado(true)
    try {
      await acao()
      if (sucesso) mostrar(sucesso, 'ok')
    } catch (e) {
      mostrar(traduzirErro(e).message, 'erro')
    } finally {
      setOcupado(false)
    }
  }

  const imprimirTeste = () =>
    executar(async () => {
      await impressora.garantirConexao()
      await carregarFontes()
      const canvas = document.createElement('canvas')
      desenharEtiquetaDeTeste(canvas, tamanhoEmPx(configuracoes.larguraMm, configuracoes.alturaMm))
      await impressora.imprimir(canvas, 1, configuracoes.densidade)
    }, 'Etiqueta de teste impressa. Confira se a moldura saiu inteira e centralizada.')

  if (!estado.suportado) {
    return (
      <div className="tela">
        <h1>Impressora</h1>
        <p className="cartao alerta">{mensagemSemSuporte(navigator.userAgent, navigator.maxTouchPoints ?? 0)}</p>
        <p className="dica">Enquanto isso, a etiqueta pode ser impressa pelo app oficial da Niimbot: toque em “Baixar PNG” na tela Etiqueta.</p>
      </div>
    )
  }

  const conectada = estado.fase === 'conectada' || estado.fase === 'imprimindo'
  const titulo = {
    desconectada: estado.conhecida ? 'Desconectada' : 'Nenhuma impressora conectada',
    conectando: 'Conectando…',
    conectada: 'Conectada',
    imprimindo: estado.progresso ? `Imprimindo ${estado.progresso.pagina} de ${estado.progresso.total}…` : 'Imprimindo…',
  }[estado.fase]

  return (
    <div className="tela">
      <h1>Impressora</h1>

      <section className={`cartao estado-impressora fase-${estado.fase}`} aria-live="polite">
        <p className="titulo-estado">{titulo}</p>
        {estado.nome && <p>Aparelho: {estado.nome}</p>}
        {conectada && <Bateria valor={estado.bateria} />}
        {conectada && estado.tampaFechada === false && <p className="alerta">Tampa aberta: feche a tampa antes de imprimir.</p>}
        {conectada && estado.papel === false && <p className="alerta">Sem etiqueta ou rolo mal encaixado.</p>}
        {conectada && estado.rolo && !estado.rolo.chip && (
          <p className="alerta">Rolo sem chip NIIMBOT reconhecido: a impressão pode sair quase em branco. Use rolo original.</p>
        )}
        {conectada && estado.rolo && estado.rolo.chip && estado.rolo.total > 0 && (
          <p>
            Rolo: {estado.rolo.usadas} de {estado.rolo.total} etiquetas usadas
          </p>
        )}
        {!conectada && estado.aviso && <p className="dica">{estado.aviso}</p>}
      </section>

      <Aviso aviso={aviso} onFechar={fechar} />

      {estado.fase === 'desconectada' && estado.conhecida && (
        <>
          <button type="button" className="botao grande" disabled={ocupado} onClick={() => void executar(() => impressora.garantirConexao(), 'Impressora conectada.')}>
            Reconectar
          </button>
          <button type="button" className="botao secundario" disabled={ocupado} onClick={() => void executar(() => impressora.conectar(), 'Impressora conectada.')}>
            Escolher outra impressora
          </button>
        </>
      )}

      {estado.fase === 'desconectada' && !estado.conhecida && (
        <button type="button" className="botao grande" disabled={ocupado} onClick={() => void executar(() => impressora.conectar(), 'Impressora conectada.')}>
          Conectar impressora
        </button>
      )}

      {estado.fase === 'conectada' && (
        <>
          <button type="button" className="botao grande" disabled={ocupado} onClick={() => void imprimirTeste()}>
            Imprimir etiqueta de teste
          </button>
          <button type="button" className="botao secundario" disabled={ocupado} onClick={() => void executar(() => impressora.liberar())}>
            Liberar impressora (para outro celular)
          </button>
        </>
      )}

      <section className="grupo ajuda">
        <h2>Primeira vez</h2>
        <ol>
          <li>Ligue a B1 segurando o botão até a luz acender, com um rolo original NIIMBOT encaixado.</li>
          <li>No celular, ligue o Bluetooth e a Localização (o Android pede a Localização para achar aparelhos Bluetooth).</li>
          <li>
            Toque em <strong>Conectar impressora</strong> e escolha na lista o nome que começa com <strong>B1</strong>. Não precisa parear nas
            configurações do Android.
          </li>
          <li>Imprima a etiqueta de teste e confira se a moldura saiu inteira. Se sair clara ou escura demais, ajuste a densidade em Configurações.</li>
        </ol>
        <p className="dica">
          Só um celular fica conectado à B1 por vez. Sem imprimir por{' '}
          {configuracoes.minutosParaLiberar > 0 ? `${configuracoes.minutosParaLiberar} min` : 'muito tempo'}, este celular solta a impressora sozinho
          {configuracoes.minutosParaLiberar > 0 ? '' : ' (desligado em Configurações)'}; ao imprimir de novo, ele reconecta sem pedir nada enquanto o app
          estiver aberto. Depois de fechar o app, é preciso escolher a B1 na lista outra vez.
        </p>
      </section>
    </div>
  )
}
