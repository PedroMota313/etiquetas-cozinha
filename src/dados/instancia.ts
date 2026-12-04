import { useSyncExternalStore } from 'react'
import { Cadastro, type EstadoCadastro } from './cadastro'
import { clientePlanilha } from './planilha'

/** O cadastro do app (itens, equipe, prazos), guardado neste aparelho e sincronizado com a planilha. */
export const cadastro = new Cadastro(localStorage, clientePlanilha)

export function useCadastro(): EstadoCadastro {
  return useSyncExternalStore(cadastro.assinar, cadastro.obterEstado)
}
