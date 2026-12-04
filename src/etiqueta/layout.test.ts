import { describe, expect, it } from 'vitest'
import {
  ALTURA_BASE,
  LARGURA_BASE,
  LINHAS_EM_BRANCO_NO_RODAPE,
  ajustarBloco,
  calcularLayout,
  cortarComReticencias,
  quebrarEmLinhas,
  textoDaFaixa,
  type ConteudoEtiqueta,
  type Medir,
} from './layout'

/** Medida falsa e previsível: cada letra ocupa meia fonte (negrito, 0,55). */
const medir: Medir = (texto, tamanho, negrito) => texto.length * tamanho * (negrito ? 0.55 : 0.5)

const conteudo: ConteudoEtiqueta = {
  descricao: 'Frango desfiado',
  tipoNome: 'Resfriado',
  faixaTemperatura: '0 a 5 °C',
  manipulacao: '24/11/2026 14:30',
  validade: '27/11/2026',
  responsavel: 'Ana',
}

describe('quebrarEmLinhas', () => {
  const porLetra = (t: string) => t.length * 10

  it('quebra entre palavras', () => {
    expect(quebrarEmLinhas('MOLHO DE TOMATE CASEIRO', 120, porLetra)).toEqual(['MOLHO DE', 'TOMATE', 'CASEIRO'])
  })

  it('quebra palavra maior que a linha por letra', () => {
    expect(quebrarEmLinhas('ABCDEFGHIJKL', 50, porLetra)).toEqual(['ABCDE', 'FGHIJ', 'KL'])
  })

  it('ignora espaços repetidos', () => {
    expect(quebrarEmLinhas('  ARROZ   COZIDO ', 1000, porLetra)).toEqual(['ARROZ COZIDO'])
  })

  it('pode quebrar logo depois de "/" ou "-" sem cortar palavra', () => {
    expect(quebrarEmLinhas('ARROZ/FEIJÃO', 80, porLetra)).toEqual(['ARROZ/', 'FEIJÃO'])
    expect(quebrarEmLinhas('PÃO-DE-LÓ', 50, porLetra)).toEqual(['PÃO-', 'DE-LÓ'])
  })

  it('não separa o sinal de um número negativo', () => {
    expect(quebrarEmLinhas('-18 °C', 30, porLetra)).toEqual(['-18', '°C'])
  })
})

describe('ajustarBloco sem cortar palavras', () => {
  const opcoes = { larguraMax: 368, alturaMax: 95, maxLinhas: 2, tamanhoMax: 48, tamanhoMin: 18, negrito: true }

  it('reduz a fonte em vez de cortar uma palavra no meio', () => {
    const r = ajustarBloco('ABOBRINHA/BERINJELA GRELHADA', opcoes, medir)
    expect(r.linhas).toEqual(['ABOBRINHA/', 'BERINJELA GRELHADA'])
  })

  it('cada linha termina numa fronteira de palavra', () => {
    const texto = 'FRALDINHA/MAMINHA ASSADA'
    const r = ajustarBloco(texto, opcoes, medir)
    expect(r.linhas.join('\n').replace('/\n', '/').replace('\n', ' ')).toBe(texto)
  })

  it('o corte com reticências mantém o texto original na última linha', () => {
    const r = ajustarBloco('ARROZ/FEIJÃO ' + 'PALAVRA '.repeat(40).trim(), opcoes, medir)
    expect(r.linhas.length).toBe(2)
    expect(r.linhas[1].endsWith('…')).toBe(true)
    expect(r.linhas.join(' ')).not.toContain('/ ')
  })
})

describe('cortarComReticencias', () => {
  it('não mexe no que cabe', () => {
    expect(cortarComReticencias('ANA', 100, (t) => t.length * 10)).toBe('ANA')
  })

  it('corta e põe reticências', () => {
    expect(cortarComReticencias('MARIA APARECIDA', 60, (t) => t.length * 10)).toBe('MARIA…')
  })
})

describe('ajustarBloco', () => {
  it('usa a maior fonte possível em 1 linha para texto curto', () => {
    const r = ajustarBloco('ARROZ', { larguraMax: 368, alturaMax: 95, maxLinhas: 2, tamanhoMax: 48, tamanhoMin: 18, negrito: true }, medir)
    expect(r).toEqual({ tamanho: 48, linhas: ['ARROZ'] })
  })

  it('reduz a fonte e usa no máximo 2 linhas para texto longo', () => {
    const r = ajustarBloco(
      'MOLHO DE TOMATE CASEIRO COM MANJERICÃO',
      { larguraMax: 368, alturaMax: 95, maxLinhas: 2, tamanhoMax: 48, tamanhoMin: 18, negrito: true },
      medir,
    )
    expect(r.linhas.length).toBe(2)
    expect(r.tamanho).toBeLessThan(48)
    for (const linha of r.linhas) expect(medir(linha, r.tamanho, true)).toBeLessThanOrEqual(368)
  })

  it('corta com reticências quando nem a fonte mínima cabe', () => {
    const enorme = 'PALAVRA '.repeat(40).trim()
    const r = ajustarBloco(enorme, { larguraMax: 368, alturaMax: 95, maxLinhas: 2, tamanhoMax: 48, tamanhoMin: 18, negrito: true }, medir)
    expect(r.linhas.length).toBe(2)
    expect(r.linhas[1].endsWith('…')).toBe(true)
    for (const linha of r.linhas) expect(medir(linha, r.tamanho, true)).toBeLessThanOrEqual(368)
  })
})

describe('textoDaFaixa', () => {
  it('junta tipo em maiúsculas e faixa', () => {
    expect(textoDaFaixa('Resfriado', '0 a 5 °C')).toBe('RESFRIADO • 0 a 5 °C')
    expect(textoDaFaixa('Congelado', '-18 °C ou menos')).toBe('CONGELADO • -18 °C ou menos')
  })

  it('não repete quando a faixa é só o nome do tipo abreviado', () => {
    expect(textoDaFaixa('Temperatura ambiente', 'Temp. ambiente')).toBe('TEMPERATURA AMBIENTE')
  })

  it('mostra só o tipo quando não há faixa', () => {
    expect(textoDaFaixa('Resfriado', '')).toBe('RESFRIADO')
  })
})

describe('calcularLayout', () => {
  it('põe a faixa do tipo logo abaixo da validade e o responsável por último', () => {
    const l = calcularLayout(conteudo, LARGURA_BASE, ALTURA_BASE, medir)
    expect(l.blocos.map((b) => b.nome)).toEqual(['descricao', 'manipulacao', 'validade', 'faixa', 'responsavel'])
    for (let i = 1; i < l.blocos.length; i++) {
      const anterior = l.blocos[i - 1]
      expect(l.blocos[i].topo).toBeGreaterThanOrEqual(anterior.topo + anterior.altura)
    }
    const validade = l.blocos[2]
    const faixa = l.blocos[3]
    expect(faixa.topo - (validade.topo + validade.altura)).toBeLessThanOrEqual(6)
  })

  it('desenha a faixa preta com o texto em branco', () => {
    const l = calcularLayout(conteudo, LARGURA_BASE, ALTURA_BASE, medir)
    const faixa = l.blocos.find((b) => b.nome === 'faixa')!
    const retangulo = l.operacoes.find((o) => o.tipo === 'retangulo')
    expect(retangulo).toMatchObject({ y: faixa.topo, altura: faixa.altura, largura: LARGURA_BASE })
    const textoFaixa = l.operacoes.find((o) => o.tipo === 'texto' && o.texto.startsWith('RESFRIADO'))
    expect(textoFaixa).toMatchObject({ texto: 'RESFRIADO • 0 a 5 °C', cor: 'branco', negrito: true })
  })

  it('escreve os textos esperados', () => {
    const l = calcularLayout(conteudo, LARGURA_BASE, ALTURA_BASE, medir)
    const textos = l.operacoes.flatMap((o) => (o.tipo === 'texto' ? [o.texto] : []))
    expect(textos).toEqual(['FRANGO DESFIADO', 'Manip.: 24/11/2026 14:30', 'VALIDADE: 27/11/2026', 'RESFRIADO • 0 a 5 °C', 'Resp.: Ana'])
  })

  it('validade é maior que a linha de manipulação', () => {
    const l = calcularLayout(conteudo, LARGURA_BASE, ALTURA_BASE, medir)
    const tamanho = (inicio: string) => l.operacoes.find((o) => o.tipo === 'texto' && o.texto.startsWith(inicio))!
    expect((tamanho('VALIDADE') as { tamanho: number }).tamanho).toBeGreaterThan((tamanho('Manip.') as { tamanho: number }).tamanho)
  })

  it.each([
    [LARGURA_BASE, ALTURA_BASE],
    [320, 160],
    [384, 400],
  ])('tudo cabe na etiqueta de %i × %i px e o rodapé fica em branco', (largura, altura) => {
    const longo: ConteudoEtiqueta = {
      ...conteudo,
      descricao: 'Molho de tomate caseiro com manjericão e alho poró',
      responsavel: 'Maria Aparecida dos Santos Oliveira Ferreira',
    }
    const l = calcularLayout(longo, largura, altura, medir)
    for (const op of l.operacoes) {
      if (op.tipo === 'texto') {
        expect(op.x).toBeGreaterThanOrEqual(0)
        expect(op.x + op.largura).toBeLessThanOrEqual(largura)
        expect(op.y).toBeLessThanOrEqual(altura - LINHAS_EM_BRANCO_NO_RODAPE)
      } else {
        expect(op.y + op.altura).toBeLessThanOrEqual(altura - LINHAS_EM_BRANCO_NO_RODAPE)
      }
    }
  })
})
