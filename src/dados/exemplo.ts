import { CONFIG_PADRAO, type Dados, type Item, type Tipo } from '../dominio/tipos'

function item(descricao: string, tipoPadrao: Tipo | null): Item {
  // Sem prazos próprios: usam os dias padrão da aba Config.
  return { descricao, tipoPadrao, dias: { resfriado: null, congelado: null, ambiente: null }, ativo: true }
}

/**
 * Dados de exemplo para testar o app antes de ligar a planilha (etapa c).
 * Não são recomendações de prazo: a planilha da cozinha é que manda.
 */
export const DADOS_EXEMPLO: Dados = {
  itens: [
    item('Frango desfiado', 'resfriado'),
    item('Arroz cozido', 'resfriado'),
    item('Feijão cozido', 'resfriado'),
    item('Molho de tomate', 'resfriado'),
    item('Carne moída', 'congelado'),
    item('Farofa', 'ambiente'),
  ],
  equipe: [
    { nome: 'Ana', ativo: true },
    { nome: 'Bruno', ativo: true },
    { nome: 'Carla', ativo: true },
  ],
  config: CONFIG_PADRAO,
}
