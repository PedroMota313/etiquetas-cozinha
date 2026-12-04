/**
 * Etiquetas de cozinha — backend na planilha Google (Apps Script publicado como Web App).
 *
 * Cole este arquivo inteiro em Extensões → Apps Script da planilha, no lugar do conteúdo de Code.gs.
 * Passo a passo: docs/planilha-apps-script.md
 *
 * Leitura:  GET  <url>/exec?acao=dados
 * Gravação: POST <url>/exec com corpo JSON em texto puro:
 *   {"acao":"addItem","descricao":"Frango desfiado","tipo_padrao":"resfriado"}   (tipo_padrao: resfriado | congelado | ambiente | null)
 *   {"acao":"addMembro","nome":"Ana"}
 * Toda resposta é JSON: {"ok":true,...} ou {"ok":false,"erro":"CODIGO","mensagem":"...","tentarDeNovo":true|false}
 */

const ABA_ITENS = 'Itens';
const ABA_EQUIPE = 'Equipe';
const ABA_CONFIG = 'Config';

const CABECALHOS = {
  Itens: ['descricao', 'tipo_padrao', 'dias_resfriado', 'dias_congelado', 'dias_ambiente', 'ativo'],
  Equipe: ['nome', 'ativo'],
  Config: ['tipo', 'faixa_temperatura', 'dias_padrao'],
};

/** Valores iniciais da aba Config. São só referência: confirme com a nutricionista/Vigilância Sanitária. */
const CONFIG_INICIAL = [
  ['Resfriado', '0 a 5 °C', 3],
  ['Congelado', '-18 °C ou menos', 30],
  ['Temperatura ambiente', 'Temp. ambiente', ''],
];

const NOMES_TIPO = { resfriado: 'Resfriado', congelado: 'Congelado', ambiente: 'Temperatura ambiente' };

// ---------- Web App ----------

function doGet(e) {
  return responder_(function () {
    const acao = (e && e.parameter && e.parameter.acao) || 'dados';
    if (acao !== 'dados') throw erro_('ACAO_INVALIDA', 'Ação desconhecida: ' + acao);
    return { ok: true, itens: lerAba_(ABA_ITENS), equipe: lerAba_(ABA_EQUIPE), config: lerAba_(ABA_CONFIG) };
  });
}

function doPost(e) {
  return responder_(function () {
    const pedido = lerPedido_(e);
    // Vários celulares gravando ao mesmo tempo: uma gravação por vez.
    const trava = LockService.getScriptLock();
    if (!trava.tryLock(20000)) throw erro_('OCUPADO', 'A planilha está ocupada. O app tenta de novo sozinho.', true);
    try {
      if (pedido.acao === 'addItem') return adicionarItem_(pedido);
      if (pedido.acao === 'addMembro') return adicionarMembro_(pedido);
      throw erro_('ACAO_INVALIDA', 'Ação desconhecida: ' + pedido.acao);
    } finally {
      SpreadsheetApp.flush();
      trava.releaseLock();
    }
  });
}

// ---------- Configuração (rodar uma vez no editor) ----------

/** Cria as abas que faltarem, com cabeçalhos e os valores iniciais da aba Config. Pode rodar de novo sem estragar nada. */
function configurarPlanilha() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(CABECALHOS).forEach(function (nome) {
    const aba = planilha.getSheetByName(nome) || planilha.insertSheet(nome);
    if (aba.getLastRow() === 0) {
      aba.appendRow(CABECALHOS[nome]);
      aba.setFrozenRows(1);
      aba.getRange(1, 1, 1, CABECALHOS[nome].length).setFontWeight('bold');
    }
  });
  const config = planilha.getSheetByName(ABA_CONFIG);
  if (config.getLastRow() === 1) config.getRange(2, 1, CONFIG_INICIAL.length, 3).setValues(CONFIG_INICIAL);
  // Nomes como texto puro: evita que "1/2 frango" vire data.
  planilha.getSheetByName(ABA_ITENS).getRange('A:A').setNumberFormat('@');
  planilha.getSheetByName(ABA_EQUIPE).getRange('A:A').setNumberFormat('@');
  // Guarda o ID para o Web App achar a planilha mesmo sem "planilha ativa".
  PropertiesService.getScriptProperties().setProperty('PLANILHA_ID', planilha.getId());
  Logger.log('Planilha pronta: abas Itens, Equipe e Config.');
}

// ---------- Gravações ----------

function adicionarItem_(pedido) {
  const descricao = textoLimpo_(pedido.descricao, 80);
  if (!descricao) throw erro_('NOME_OBRIGATORIO', 'Item sem descrição.');
  const tipo = pedido.tipo_padrao ? NOMES_TIPO[pedido.tipo_padrao] : '';
  if (tipo === undefined) throw erro_('TIPO_INVALIDO', 'Tipo desconhecido: ' + pedido.tipo_padrao);
  return acrescentarSeNovo_(ABA_ITENS, 'descricao', descricao, { tipo_padrao: tipo, ativo: true });
}

function adicionarMembro_(pedido) {
  const nome = textoLimpo_(pedido.nome, 60);
  if (!nome) throw erro_('NOME_OBRIGATORIO', 'Nome vazio.');
  return acrescentarSeNovo_(ABA_EQUIPE, 'nome', nome, { ativo: true });
}

/**
 * Acrescenta a linha só se ainda não existir o mesmo nome (sem diferenciar acento e maiúscula).
 * Assim, um celular que reenvia a mesma gravação (fila offline) não duplica nada.
 */
function acrescentarSeNovo_(nomeAba, colunaNome, valor, outros) {
  const aba = aba_(nomeAba);
  const valores = aba.getDataRange().getValues();
  const cabecalho = valores[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const indice = cabecalho.indexOf(colunaNome);
  if (indice < 0) throw erro_('ABA_INVALIDA', 'A aba "' + nomeAba + '" não tem a coluna "' + colunaNome + '".', true);
  const alvo = normalizar_(valor);
  const existe = valores.slice(1).some(function (linha) { return normalizar_(String(linha[indice])) === alvo; });
  if (existe) return { ok: true, duplicado: true };
  const campos = Object.assign({}, outros);
  campos[colunaNome] = protegerFormula_(valor);
  aba.appendRow(cabecalho.map(function (h) { return h in campos ? campos[h] : ''; }));
  return { ok: true, duplicado: false };
}

// ---------- Leitura ----------

/** Linhas da aba como objetos {coluna: valor}, ignorando linhas vazias. */
function lerAba_(nomeAba) {
  const valores = aba_(nomeAba).getDataRange().getValues();
  if (valores.length === 0) return [];
  const cabecalho = valores[0].map(function (h) { return String(h).trim().toLowerCase(); });
  return valores
    .slice(1)
    .filter(function (linha) { return linha.some(function (c) { return c !== '' && c !== null; }); })
    .map(function (linha) {
      const objeto = {};
      cabecalho.forEach(function (h, i) { if (h) objeto[h] = linha[i]; });
      return objeto;
    });
}

// ---------- Utilitários ----------

function planilha_() {
  const ativa = SpreadsheetApp.getActiveSpreadsheet();
  if (ativa) return ativa;
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  if (!id) throw erro_('SEM_PLANILHA', 'Rode a função configurarPlanilha uma vez no editor do Apps Script.', true);
  return SpreadsheetApp.openById(id);
}

function aba_(nome) {
  const aba = planilha_().getSheetByName(nome);
  if (!aba) throw erro_('ABA_FALTANDO', 'Falta a aba "' + nome + '" na planilha. Rode configurarPlanilha no Apps Script.', true);
  return aba;
}

function lerPedido_(e) {
  if (!e || !e.postData || !e.postData.contents) throw erro_('CORPO_INVALIDO', 'Pedido vazio.');
  try {
    return JSON.parse(e.postData.contents);
  } catch (_) {
    throw erro_('JSON_INVALIDO', 'Pedido em formato inválido.');
  }
}

function normalizar_(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Texto de uma linha só, sem caracteres de controle, com tamanho máximo. */
function textoLimpo_(valor, maximo) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximo);
}

/** Texto que começa com = + - @ viraria fórmula: o apóstrofo faz a planilha guardar como texto. */
function protegerFormula_(texto) {
  return /^[=+\-@]/.test(texto) ? "'" + texto : texto;
}

/**
 * Erro com código. tentarDeNovo = true quando o problema não é do pedido (planilha ocupada ou mal configurada):
 * o app mantém a gravação na fila em vez de descartá-la.
 */
function erro_(codigo, mensagem, tentarDeNovo) {
  const e = new Error(mensagem);
  e.codigo = codigo;
  e.tentarDeNovo = Boolean(tentarDeNovo);
  return e;
}

function responder_(acao) {
  let resultado;
  try {
    resultado = acao();
  } catch (e) {
    resultado = {
      ok: false,
      erro: e.codigo || 'ERRO_INTERNO',
      mensagem: String((e && e.message) || e),
      tentarDeNovo: e.codigo ? e.tentarDeNovo : true,
    };
  }
  return ContentService.createTextOutput(JSON.stringify(resultado)).setMimeType(ContentService.MimeType.JSON);
}
