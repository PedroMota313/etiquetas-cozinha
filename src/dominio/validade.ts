import { dataDe, dataHoraValida, dataValida, somarDias } from './datas'
import { configDoTipo, type ConfigTipo, type Item, type Tipo } from './tipos'

export interface Prazo {
  dias: number | null
  /** De onde veio o prazo: do item, do padrão do tipo (aba Config), de lugar nenhum, ou o prazo do item está ilegível. */
  origem: 'item' | 'tipo' | 'nenhum' | 'invalido'
}

/**
 * Prazo em dias para o item no tipo escolhido:
 * prazo do item para aquele tipo → senão dias_padrao do tipo → senão nenhum.
 */
export function prazoEmDias(item: Item | undefined, tipo: Tipo | null, config: ConfigTipo[]): Prazo {
  if (tipo === null) return { dias: null, origem: 'nenhum' }
  const doItem = item?.dias[tipo] ?? null
  // Prazo do item ilegível: nunca cai no padrão do tipo (que pode ser maior); a validade passa a ser digitada.
  if (doItem === 'invalido') return { dias: null, origem: 'invalido' }
  if (doItem !== null) return { dias: doItem, origem: 'item' }
  const doTipo = configDoTipo(config, tipo).diasPadrao
  if (doTipo !== null) return { dias: doTipo, origem: 'tipo' }
  return { dias: null, origem: 'nenhum' }
}

export interface EntradaValidade {
  /** Data e hora de manipulação, "AAAA-MM-DDTHH:mm" (hora de São Paulo). */
  manipulacao: string
  prazoDias: number | null
  /**
   * Validade digitada pela pessoa ("AAAA-MM-DD"); null = usar o cálculo automático;
   * "" = a pessoa apagou o campo (fica vazio até ela digitar ou pedir o recálculo).
   */
  manual: string | null
}

export interface Validade {
  /** Validade que vai na etiqueta ("AAAA-MM-DD"), ou null se ainda não dá para imprimir. */
  valor: string | null
  /** Resultado do cálculo automático, para mostrar ao lado do campo. */
  automatica: string | null
  editadaManualmente: boolean
  /** Sem prazo definido: a pessoa precisa digitar a validade. */
  obrigatoria: boolean
  /** Mensagem que impede a impressão, ou null se está tudo certo. */
  problema: string | null
}

export function resolverValidade({ manipulacao, prazoDias, manual }: EntradaValidade): Validade {
  const obrigatoria = prazoDias === null
  if (!dataHoraValida(manipulacao)) {
    return { valor: null, automatica: null, editadaManualmente: false, obrigatoria, problema: 'Informe a data e hora de manipulação.' }
  }

  const diaManipulacao = dataDe(manipulacao)
  const automatica = prazoDias === null ? null : somarDias(diaManipulacao, prazoDias)

  if (manual === '') {
    return { valor: null, automatica, editadaManualmente: true, obrigatoria, problema: 'Informe a validade.' }
  }

  if (manual !== null) {
    if (!dataValida(manual)) {
      return { valor: null, automatica, editadaManualmente: true, obrigatoria, problema: 'Data de validade inválida.' }
    }
    const problema = manual < diaManipulacao ? 'A validade não pode ser anterior à data de manipulação.' : null
    return { valor: manual, automatica, editadaManualmente: manual !== automatica, obrigatoria, problema }
  }

  if (automatica === null) {
    return {
      valor: null,
      automatica: null,
      editadaManualmente: false,
      obrigatoria,
      problema: 'Informe a validade: não há prazo cadastrado para este item neste tipo.',
    }
  }

  return { valor: automatica, automatica, editadaManualmente: false, obrigatoria, problema: null }
}
