// Fonte embutida no app (funciona offline e é igual em todos os celulares).
import '@fontsource/roboto-condensed/latin-400.css'
import '@fontsource/roboto-condensed/latin-700.css'

const FAMILIA = '"Roboto Condensed", "Arial Narrow", sans-serif'
const AMOSTRA = 'AÃÇÉÍÕÚ ãçéíõú 0123456789 °•…:/.'

export function fonteCanvas(tamanhoPx: number, negrito: boolean): string {
  return `${negrito ? 700 : 400} ${tamanhoPx}px ${FAMILIA}`
}

let carregando: Promise<void> | null = null

/**
 * Garante que a fonte já carregou antes de desenhar no canvas;
 * senão o canvas usa outra fonte e a etiqueta sai diferente da prévia.
 */
export function carregarFontes(): Promise<void> {
  carregando ??= Promise.all([
    document.fonts.load(fonteCanvas(20, false), AMOSTRA),
    document.fonts.load(fonteCanvas(20, true), AMOSTRA),
  ]).then(
    () => undefined,
    () => undefined, // se falhar, desenha com a fonte de reserva
  )
  return carregando
}
