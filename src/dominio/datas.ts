/**
 * Datas da etiqueta.
 *
 * Tudo é tratado como "hora de parede" de São Paulo, em texto:
 *   - data-hora: "AAAA-MM-DDTHH:mm" (mesmo formato do <input type="datetime-local">)
 *   - data:      "AAAA-MM-DD"       (mesmo formato do <input type="date">)
 *
 * Só o instante "agora" é convertido para São Paulo (via Intl, que usa a base de fusos do navegador).
 * A soma de dias é feita no calendário, com Date.UTC, e por isso não depende do fuso do aparelho.
 */

export const FUSO = 'America/Sao_Paulo'

const formatoSaoPaulo = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/
const RE_DATA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

function dataExiste(ano: number, mes: number, dia: number): boolean {
  if (mes < 1 || mes > 12 || dia < 1) return false
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

/** Data e hora atuais em São Paulo, no formato "AAAA-MM-DDTHH:mm". */
export function agoraEmSaoPaulo(agora: Date = new Date()): string {
  const partes: Record<string, string> = {}
  for (const p of formatoSaoPaulo.formatToParts(agora)) partes[p.type] = p.value
  const hora = partes.hour === '24' ? '00' : partes.hour // proteção para motores antigos
  return `${partes.year}-${partes.month}-${partes.day}T${hora}:${partes.minute}`
}

export function dataValida(data: string): boolean {
  const m = RE_DATA.exec(data)
  return m !== null && dataExiste(Number(m[1]), Number(m[2]), Number(m[3]))
}

export function dataHoraValida(dataHora: string): boolean {
  const m = RE_DATA_HORA.exec(dataHora)
  if (m === null) return false
  const hora = Number(m[4])
  const minuto = Number(m[5])
  return dataExiste(Number(m[1]), Number(m[2]), Number(m[3])) && hora <= 23 && minuto <= 59
}

/** "AAAA-MM-DDTHH:mm" → "AAAA-MM-DD". */
export function dataDe(dataHora: string): string {
  return dataHora.slice(0, 10)
}

/** Soma dias de calendário a uma data "AAAA-MM-DD". */
export function somarDias(data: string, dias: number): string {
  const m = RE_DATA.exec(data)
  if (m === null) throw new Error(`Data inválida: ${data}`)
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + dias))
  return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`
}

/** "AAAA-MM-DD" → "dd/mm/aaaa". */
export function formatarData(data: string): string {
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano}`
}

/** "AAAA-MM-DDTHH:mm" → "dd/mm/aaaa hh:mm". */
export function formatarDataHora(dataHora: string): string {
  return `${formatarData(dataDe(dataHora))} ${dataHora.slice(11, 16)}`
}
