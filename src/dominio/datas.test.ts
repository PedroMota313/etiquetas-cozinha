import { afterEach, describe, expect, it } from 'vitest'
import {
  agoraEmSaoPaulo,
  dataDe,
  dataHoraValida,
  dataValida,
  formatarData,
  formatarDataHora,
  somarDias,
} from './datas'

const fusoOriginal = process.env.TZ

afterEach(() => {
  process.env.TZ = fusoOriginal
})

describe('fuso dos testes', () => {
  it('roda fora do fuso de São Paulo (Asia/Tokyo, UTC+9)', () => {
    // Garante que a configuração do Vitest valeu; senão os testes de fuso não provariam nada.
    expect(new Date('2026-01-01T00:00:00Z').getTimezoneOffset()).toBe(-540)
  })
})

describe('agoraEmSaoPaulo', () => {
  it('converte um instante UTC para a hora de São Paulo (UTC-3)', () => {
    expect(agoraEmSaoPaulo(new Date('2026-11-24T17:30:00Z'))).toBe('2026-11-24T14:30')
  })

  it('usa a data de São Paulo quando em UTC já é o dia seguinte', () => {
    // 02:30 UTC do dia 25 = 23:30 do dia 24 em São Paulo.
    expect(agoraEmSaoPaulo(new Date('2026-11-25T02:30:00Z'))).toBe('2026-11-24T23:30')
  })

  it('vira o ano corretamente em São Paulo', () => {
    expect(agoraEmSaoPaulo(new Date('2027-01-01T02:59:00Z'))).toBe('2026-12-31T23:59')
    expect(agoraEmSaoPaulo(new Date('2027-01-01T03:00:00Z'))).toBe('2027-01-01T00:00')
  })

  it('mostra meia-noite como 00, nunca 24', () => {
    expect(agoraEmSaoPaulo(new Date('2026-06-15T03:00:00Z'))).toBe('2026-06-15T00:00')
  })

  it('não tem horário de verão (abolido em 2019): janeiro também é UTC-3', () => {
    expect(agoraEmSaoPaulo(new Date('2027-01-15T15:00:00Z'))).toBe('2027-01-15T12:00')
  })

  it.each(['UTC', 'America/New_York', 'Europe/Lisbon', 'Asia/Tokyo', 'Pacific/Kiritimati', 'America/Manaus'])(
    'dá o mesmo resultado com o aparelho no fuso %s',
    (fuso) => {
      process.env.TZ = fuso
      expect(agoraEmSaoPaulo(new Date('2026-11-25T02:30:00Z'))).toBe('2026-11-24T23:30')
    },
  )
})

describe('somarDias', () => {
  it('soma dentro do mês', () => {
    expect(somarDias('2026-11-24', 3)).toBe('2026-11-27')
  })

  it('vira o mês', () => {
    expect(somarDias('2026-11-29', 3)).toBe('2026-12-02')
    expect(somarDias('2026-04-30', 1)).toBe('2026-05-01')
  })

  it('vira o ano', () => {
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('respeita fevereiro em ano comum e bissexto', () => {
    expect(somarDias('2027-02-27', 3)).toBe('2027-03-02')
    expect(somarDias('2028-02-27', 3)).toBe('2028-03-01')
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('soma prazos longos (congelado 30 e 90 dias)', () => {
    expect(somarDias('2026-11-24', 30)).toBe('2026-12-24')
    expect(somarDias('2026-12-15', 90)).toBe('2027-03-15')
  })

  it('aceita zero dias (consumir no mesmo dia)', () => {
    expect(somarDias('2026-11-24', 0)).toBe('2026-11-24')
  })

  it.each(['UTC', 'America/New_York', 'Pacific/Kiritimati'])('não depende do fuso do aparelho (%s)', (fuso) => {
    process.env.TZ = fuso
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02')
  })
})

describe('formatação pt-BR', () => {
  it('formata data como dd/mm/aaaa', () => {
    expect(formatarData('2027-01-02')).toBe('02/01/2027')
  })

  it('formata data e hora como dd/mm/aaaa hh:mm', () => {
    expect(formatarDataHora('2026-11-24T09:05')).toBe('24/11/2026 09:05')
  })

  it('extrai a data de um valor data-hora', () => {
    expect(dataDe('2026-11-24T23:30')).toBe('2026-11-24')
  })
})

describe('validação', () => {
  it('aceita datas reais', () => {
    expect(dataValida('2028-02-29')).toBe(true)
    expect(dataHoraValida('2026-11-24T14:30')).toBe(true)
  })

  it('recusa datas impossíveis ou vazias', () => {
    expect(dataValida('2027-02-29')).toBe(false)
    expect(dataValida('2026-13-01')).toBe(false)
    expect(dataValida('')).toBe(false)
    expect(dataHoraValida('2026-11-24T24:00')).toBe(false)
    expect(dataHoraValida('2026-11-24')).toBe(false)
  })
})
