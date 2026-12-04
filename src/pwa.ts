import { registerSW } from 'virtual:pwa-register'
import { impressora } from './impressora/instancia'

const UMA_HORA = 60 * 60 * 1000

/**
 * Service worker: guarda o app no celular para abrir sem internet.
 * Versão nova publicada é baixada em segundo plano e só entra quando o app vai para o fundo
 * (outra tela, celular bloqueado). Assim nunca recarrega no meio de uma impressão.
 */
export function registrarServiceWorker(): void {
  let haVersaoNova = false
  const atualizar = registerSW({
    onNeedRefresh() {
      haVersaoNova = true
    },
    onRegisteredSW(_url, registro) {
      if (registro) setInterval(() => void registro.update(), UMA_HORA)
    },
  })
  document.addEventListener('visibilitychange', () => {
    // "conectando" também conta: ao tocar em IMPRIMIR a reconexão vem antes da impressão em si.
    const fase = impressora.obterEstado().fase
    if (haVersaoNova && document.visibilityState === 'hidden' && fase !== 'imprimindo' && fase !== 'conectando') {
      void atualizar(true)
    }
  })
}
