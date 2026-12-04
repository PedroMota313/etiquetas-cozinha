import { useEffect, useState } from 'react'
import { SeloImpressora } from './componentes/StatusImpressora'
import { cadastro, useCadastro } from './dados/instancia'
import { impressora, useImpressora } from './impressora/instancia'
import { URL_PLANILHA_PADRAO, useConfiguracoes } from './preferencias'
import { Configuracoes } from './telas/Configuracoes'
import { Impressora } from './telas/Impressora'
import { NovaEtiqueta } from './telas/NovaEtiqueta'

type Aba = 'etiqueta' | 'impressora' | 'configuracoes'

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'etiqueta', rotulo: 'Etiqueta' },
  { id: 'impressora', rotulo: 'Impressora' },
  { id: 'configuracoes', rotulo: 'Config.' },
]

export default function App() {
  const [aba, setAba] = useState<Aba>('etiqueta')
  const estadoCadastro = useCadastro()
  const [configuracoes, setConfiguracoes] = useConfiguracoes()
  const estadoImpressora = useImpressora()

  useEffect(() => {
    impressora.definirMinutosParaLiberar(configuracoes.minutosParaLiberar)
  }, [configuracoes.minutosParaLiberar])

  // Sincroniza ao abrir (e ao trocar a URL), ao voltar a internet e ao voltar para o app.
  const urlPlanilha = configuracoes.urlPlanilha || URL_PLANILHA_PADRAO
  useEffect(() => {
    cadastro.definirUrl(urlPlanilha)
  }, [urlPlanilha])

  useEffect(() => {
    const sincronizar = () => void cadastro.sincronizar()
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') sincronizar()
    }
    window.addEventListener('online', sincronizar)
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      window.removeEventListener('online', sincronizar)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [])

  return (
    <div className="app">
      <header className="topo">
        <span className="marca">Etiquetas</span>
        <SeloImpressora estado={estadoImpressora} onAbrir={() => setAba('impressora')} />
      </header>

      {/* As telas ficam montadas para não perder o que foi digitado ao trocar de aba. */}
      <main>
        <div hidden={aba !== 'etiqueta'}>
          <NovaEtiqueta
            dados={estadoCadastro.dados}
            configuracoes={configuracoes}
            adicionarItem={(descricao, tipo) => cadastro.adicionarItem(descricao, tipo)}
            adicionarMembro={(nome) => cadastro.adicionarMembro(nome)}
            onAbrirImpressora={() => setAba('impressora')}
          />
        </div>
        <div hidden={aba !== 'impressora'}>
          <Impressora configuracoes={configuracoes} />
        </div>
        <div hidden={aba !== 'configuracoes'}>
          <Configuracoes
            configuracoes={configuracoes}
            onMudar={setConfiguracoes}
            cadastro={estadoCadastro}
            onSincronizar={() => void cadastro.sincronizar()}
          />
        </div>
      </main>

      <nav className="abas" aria-label="Telas">
        {ABAS.map((a) => (
          <button key={a.id} type="button" className={aba === a.id ? 'ativa' : undefined} aria-current={aba === a.id ? 'page' : undefined} onClick={() => setAba(a.id)}>
            {a.rotulo}
          </button>
        ))}
      </nav>
    </div>
  )
}
