import { useEffect, useMemo, useRef, useState } from 'react'
import { Aviso } from '../componentes/Aviso'
import { useAviso } from '../componentes/useAviso'
import { BotoesTipo } from '../componentes/BotoesTipo'
import { BuscaItem } from '../componentes/BuscaItem'
import { CampoResponsavel } from '../componentes/CampoResponsavel'
import { Previa } from '../componentes/Previa'
import { SeletorCopias } from '../componentes/SeletorCopias'
import { acharItem } from '../dominio/busca'
import { agoraEmSaoPaulo, dataDe, dataHoraValida, formatarData, formatarDataHora } from '../dominio/datas'
import { normalizar } from '../dominio/texto'
import { configDoTipo, type Dados, type Item, type Membro, type Tipo } from '../dominio/tipos'
import { prazoEmDias, resolverValidade } from '../dominio/validade'
import { desenharEtiqueta, tamanhoEmPx } from '../etiqueta/desenhar'
import { carregarFontes } from '../etiqueta/fontes'
import type { ConteudoEtiqueta } from '../etiqueta/layout'
import { baixarPng, nomeDoArquivo } from '../etiqueta/png'
import { traduzirErro } from '../impressora/erros'
import { impressora, useImpressora } from '../impressora/instancia'
import { MAX_RECENTES, useRecentes, useUltimoResponsavel, type Configuracoes } from '../preferencias'

interface Props {
  dados: Dados
  configuracoes: Configuracoes
  adicionarItem: (descricao: string, tipoPadrao: Tipo | null) => Item
  adicionarMembro: (nome: string) => Membro
  onAbrirImpressora: () => void
}

/** Hora atual de São Paulo, atualizada a cada segundo (só re-renderiza quando o minuto muda). */
function useAgora(): string {
  const [agora, setAgora] = useState(() => agoraEmSaoPaulo())
  useEffect(() => {
    const atualizar = () => setAgora(agoraEmSaoPaulo())
    const timer = setInterval(atualizar, 1000)
    document.addEventListener('visibilitychange', atualizar)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', atualizar)
    }
  }, [])
  return agora
}

function plural(n: number, singular: string, varios: string): string {
  return `${n} ${n === 1 ? singular : varios}`
}

export function NovaEtiqueta({ dados, configuracoes, adicionarItem, adicionarMembro, onAbrirImpressora }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estadoImpressora = useImpressora()
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<Tipo | null>(null)
  const agora = useAgora()
  const [manipulacaoManual, setManipulacaoManual] = useState<string | null>(null)
  const [validadeManual, setValidadeManual] = useState<string | null>(null)
  const [responsavel, setResponsavel] = useUltimoResponsavel()
  const [copias, setCopias] = useState(1)
  const [recentes, setRecentes] = useRecentes()
  const [tentou, setTentou] = useState(false)
  // Separados: imprimir (ou conectar) não pode bloquear o "Baixar PNG", que é o plano B.
  const [imprimindo, setImprimindo] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const { aviso, mostrar, fechar } = useAviso()

  const manipulacao = manipulacaoManual ?? agora
  const item = acharItem(dados.itens, descricao)
  const prazo = prazoEmDias(item, tipo, dados.config)
  const validade = resolverValidade({ manipulacao, prazoDias: prazo.dias, manual: validadeManual })
  const configTipo = tipo === null ? null : configDoTipo(dados.config, tipo)
  const tamanho = useMemo(
    () => tamanhoEmPx(configuracoes.larguraMm, configuracoes.alturaMm),
    [configuracoes.larguraMm, configuracoes.alturaMm],
  )

  // Trocou de item ou de tipo: a validade digitada à mão deixa de valer e volta o cálculo automático.
  // A chave é o texto digitado (normalizado), e não o item do cadastro: assim, trocar entre dois itens
  // de texto livre também zera, e "Salvar no cadastro" (mesmo texto) não apaga a validade digitada.
  const contexto = `${normalizar(descricao)}|${tipo ?? ''}`
  const [contextoAnterior, setContextoAnterior] = useState(contexto)
  if (contexto !== contextoAnterior) {
    setContextoAnterior(contexto)
    setValidadeManual(null)
  }

  // Redesenhar a prévia a cada render é barato (384 × 240 px), então não vale memorizar.
  const conteudo: ConteudoEtiqueta = {
    descricao: descricao.trim() || 'Item',
    tipoNome: configTipo?.nome ?? 'Tipo',
    faixaTemperatura: configTipo?.faixaTemperatura ?? '',
    manipulacao: dataHoraValida(manipulacao) ? formatarDataHora(manipulacao) : '__/__/____ __:__',
    validade: validade.valor === null ? '__/__/____' : formatarData(validade.valor),
    responsavel: responsavel.trim() || '—',
  }

  const problemas = {
    descricao: descricao.trim() === '' ? 'Escolha ou digite o item.' : null,
    tipo: tipo === null ? 'Escolha o tipo: Resfriado, Congelado ou Temperatura ambiente.' : null,
    manipulacao: dataHoraValida(manipulacao) ? null : 'Informe a data e hora de manipulação.',
    validade: tipo === null ? null : validade.problema,
    responsavel: responsavel.trim() === '' ? 'Escolha o responsável.' : null,
  }
  const primeiroProblema = Object.values(problemas).find((p) => p !== null) ?? null
  const validadeEmDestaque = tipo !== null && validade.valor === null

  // Item do cadastro escolhido: o tipo vem do tipo_padrao; sem tipo_padrao, a pessoa precisa escolher.
  const escolherItem = (escolhido: Item) => {
    setDescricao(escolhido.descricao)
    setTipo(escolhido.tipoPadrao)
  }

  const digitarItem = (texto: string) => {
    setDescricao(texto)
    // Digitou o nome completo de outro item do cadastro: vale a mesma regra de escolher na lista.
    const exato = acharItem(dados.itens, texto)
    if (exato !== undefined && exato !== item) setTipo(exato.tipoPadrao)
  }

  /**
   * Depois de imprimir ou baixar com sucesso: guarda nos recentes e prepara a próxima etiqueta.
   * Manipulação volta para "agora" e a validade volta ao cálculo automático (ou ao campo obrigatório),
   * para que uma data digitada para um lote nunca passe sem querer para o lote seguinte.
   */
  const depoisDeGerar = (noToque: { manipulacaoManual: string | null; validadeManual: string | null; copias: number }) => {
    const nome = descricao.trim()
    setRecentes((lista) =>
      [{ descricao: item?.descricao ?? nome, tipo }, ...lista.filter((r) => normalizar(r.descricao) !== normalizar(nome))].slice(0, MAX_RECENTES),
    )
    // Só limpa o que continua igual ao momento do toque: o que a pessoa já mudou
    // para a próxima etiqueta enquanto a impressão andava fica como ela deixou.
    setManipulacaoManual((atual) => (atual === noToque.manipulacaoManual ? null : atual))
    setValidadeManual((atual) => (atual === noToque.validadeManual ? null : atual))
    setCopias((atual) => (atual === noToque.copias ? 1 : atual))
    setTentou(false)
  }

  /** Confere o formulário antes de gerar a etiqueta; mostra o primeiro problema e destaca os campos. */
  const formularioOk = (): boolean => {
    setTentou(true)
    if (primeiroProblema !== null) {
      mostrar(primeiroProblema, 'erro')
      return false
    }
    return true
  }

  /**
   * Desenha a etiqueta num canvas próprio, com os dados do momento do toque.
   * É a mesma função da prévia (mesmo bitmap), mas a prévia pode mudar enquanto a impressão anda.
   */
  const gerarCanvas = async (): Promise<HTMLCanvasElement> => {
    await carregarFontes()
    const canvas = document.createElement('canvas')
    desenharEtiqueta(canvas, conteudo, tamanho)
    return canvas
  }

  const imprimir = async () => {
    if (imprimindo || !formularioOk()) return
    const noToque = { manipulacaoManual, validadeManual, copias }
    setImprimindo(true)
    try {
      // Primeiro a conexão: se precisar abrir a lista de impressoras, o Chrome exige que seja logo após o toque.
      await impressora.garantirConexao()
      const canvas = await gerarCanvas()
      await impressora.imprimir(canvas, copias, configuracoes.densidade)
      mostrar(`${plural(copias, 'etiqueta impressa', 'etiquetas impressas')}.`, 'ok')
      depoisDeGerar(noToque)
    } catch (e) {
      mostrar(traduzirErro(e).message, 'erro')
    } finally {
      setImprimindo(false)
    }
  }

  const baixar = async () => {
    if (baixando || !formularioOk()) return
    const noToque = { manipulacaoManual, validadeManual, copias }
    setBaixando(true)
    try {
      const canvas = await gerarCanvas()
      await baixarPng(canvas, nomeDoArquivo(descricao, conteudo.validade))
      mostrar('PNG baixado. Abra no app oficial da Niimbot para imprimir.', 'ok')
      depoisDeGerar(noToque)
    } catch (e) {
      mostrar(e instanceof Error ? e.message : String(e), 'erro')
    } finally {
      setBaixando(false)
    }
  }

  const textoBotao = (() => {
    if (estadoImpressora.fase === 'imprimindo') {
      const p = estadoImpressora.progresso
      return p && p.total > 1 ? `Imprimindo ${p.pagina}/${p.total}…` : 'Imprimindo…'
    }
    if (estadoImpressora.fase === 'conectando') return 'Conectando…'
    if (imprimindo) return 'Aguarde…'
    return `IMPRIMIR (${copias})`
  })()

  const dicaImpressora = (() => {
    if (!estadoImpressora.suportado) return 'Este navegador não tem Bluetooth: use “Baixar PNG”.'
    if (estadoImpressora.fase === 'desconectada') {
      return estadoImpressora.conhecida ? 'B1 desconectada: ela reconecta sozinha ao imprimir.' : 'Ao imprimir, escolha a B1 na lista do Chrome.'
    }
    if (estadoImpressora.fase === 'conectada' && estadoImpressora.tampaFechada === false) return 'Tampa da impressora aberta.'
    if (estadoImpressora.fase === 'conectada' && estadoImpressora.papel === false) return 'Impressora sem etiqueta ou rolo mal encaixado.'
    return null
  })()

  const salvarItem = () => {
    const salvo = adicionarItem(descricao, tipo)
    if (salvo.ativo) {
      setDescricao(salvo.descricao)
      mostrar(`“${salvo.descricao}” salvo no cadastro.`, 'ok')
    } else {
      mostrar(`“${salvo.descricao}” já existe no cadastro, mas está inativo na planilha.`, 'info')
    }
  }

  const salvarMembro = (nome: string) => {
    const salvo = adicionarMembro(nome)
    setResponsavel(salvo.nome)
    mostrar(`${salvo.nome} salvo na equipe.`, 'ok')
  }

  const dicaValidade = (() => {
    if (validade.editadaManualmente) return null
    if (prazo.dias !== null && configTipo !== null) {
      const origem = prazo.origem === 'item' ? 'prazo do item' : `padrão ${configTipo.nome.toLowerCase()}`
      return `+${plural(prazo.dias, 'dia', 'dias')} · ${origem}`
    }
    if (prazo.origem === 'invalido') return 'O prazo deste item na planilha está ilegível (use só o número de dias): informe a validade.'
    if (tipo !== null) return 'Sem prazo cadastrado: informe a validade.'
    return 'Escolha o tipo para calcular.'
  })()

  const mostrarErro = (campo: keyof typeof problemas) => tentou && problemas[campo] !== null

  return (
    <div className="tela nova-etiqueta">
      <BuscaItem valor={descricao} itens={dados.itens} invalido={mostrarErro('descricao')} onDigitar={digitarItem} onEscolher={escolherItem} />

      {recentes.length > 0 && (
        <div className="recentes" aria-label="Itens recentes">
          {recentes.map((r) => (
            <button
              key={r.descricao}
              type="button"
              className="chip"
              onClick={() => {
                setDescricao(r.descricao)
                setTipo(r.tipo ?? acharItem(dados.itens, r.descricao)?.tipoPadrao ?? null)
              }}
            >
              {r.descricao}
            </button>
          ))}
        </div>
      )}

      {descricao.trim() !== '' && item === undefined && (
        <button type="button" className="botao secundario largo" onClick={salvarItem}>
          Salvar “{descricao.trim()}” no cadastro
        </button>
      )}

      <BotoesTipo valor={tipo} config={dados.config} invalido={mostrarErro('tipo')} onEscolher={setTipo} />

      <Previa canvasRef={canvasRef} conteudo={conteudo} tamanho={tamanho} />

      <div className="campo">
        <label htmlFor="manipulacao">Manipulação</label>
        <div className="linha-campo">
          <input
            id="manipulacao"
            type="datetime-local"
            className={mostrarErro('manipulacao') ? 'invalido' : undefined}
            value={manipulacao}
            onChange={(e) => setManipulacaoManual(e.target.value)}
          />
          <button type="button" className="botao secundario" disabled={manipulacaoManual === null} onClick={() => setManipulacaoManual(null)}>
            Agora
          </button>
        </div>
        <p className="dica">{manipulacaoManual === null ? 'Data e hora atuais (São Paulo).' : 'Editada à mão.'}</p>
      </div>

      <div className="campo">
        <label htmlFor="validade">Validade</label>
        <div className="linha-campo">
          <input
            id="validade"
            type="date"
            className={validadeEmDestaque || mostrarErro('validade') ? 'invalido' : undefined}
            value={validadeManual ?? validade.valor ?? ''}
            min={dataHoraValida(manipulacao) ? dataDe(manipulacao) : undefined}
            required={validade.obrigatoria}
            onChange={(e) => setValidadeManual(e.target.value)}
          />
          {validade.editadaManualmente && validade.automatica !== null && (
            <button type="button" className="botao secundario" onClick={() => setValidadeManual(null)}>
              Recalcular
            </button>
          )}
        </div>
        <p className={`dica${validadeEmDestaque ? ' dica-alerta' : ''}`}>
          {validade.editadaManualmente
            ? validade.automatica === null
              ? 'Validade informada à mão.'
              : `Editada à mão (o cálculo daria ${formatarData(validade.automatica)}).`
            : dicaValidade}
          {tipo !== null && validade.problema !== null && validade.problema !== dicaValidade && validade.valor !== null && (
            <strong> {validade.problema}</strong>
          )}
        </p>
      </div>

      <CampoResponsavel
        valor={responsavel}
        equipe={dados.equipe}
        invalido={mostrarErro('responsavel')}
        onMudar={setResponsavel}
        onSalvarNaEquipe={salvarMembro}
      />

      <SeletorCopias valor={copias} onMudar={setCopias} />

      <div className="barra-acoes">
        <Aviso aviso={aviso} onFechar={fechar} />
        {dicaImpressora !== null && aviso === null && (
          <button type="button" className="dica-impressora" onClick={onAbrirImpressora}>
            {dicaImpressora}
          </button>
        )}
        <div className="botoes-acoes">
          <button type="button" className="botao secundario png" disabled={baixando} onClick={() => void baixar()}>
            Baixar PNG
          </button>
          <button
            type="button"
            className="botao imprimir"
            disabled={imprimindo || !estadoImpressora.suportado}
            onClick={() => void imprimir()}
          >
            {textoBotao}
          </button>
        </div>
      </div>
    </div>
  )
}
