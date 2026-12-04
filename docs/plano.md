# Plano — Etiquetas de cozinha (NIIMBOT B1)

Aprovado em 24/11/2026. Este documento resume o que foi decidido antes de começar a construir.

## Objetivo

PWA em pt-BR para criar e imprimir etiquetas de alimentos manipulados/armazenados (boas práticas, RDC ANVISA 216/2004) numa NIIMBOT B1, direto do celular Android via Web Bluetooth. Vários celulares ao mesmo tempo, sem login, mãos ocupadas e pressa.

**Sucesso (critérios de aceite)**

- 3 cópias de "Frango desfiado – Resfriado" num Android, validade +3 dias, digitando só o item.
- Item novo cadastrado num celular aparece no outro após sincronizar.
- Com Wi-Fi desligado, o app abre, mostra os itens e imprime.

**Não é objetivo (por enquanto)**: login, iPhone, editar/apagar itens pelo app, histórico de impressões.

## Decisões do dono

| Tema | Decisão |
|---|---|
| Node.js | Instalado via winget neste PC |
| Hospedagem | GitHub Pages (repositório público `etiquetas-cozinha`) |
| Conexão com a B1 | Fica conectada enquanto usam; solta sozinha após 3 min sem imprimir (ajustável) + botão "Liberar impressora" |
| Histórico de impressões | Não por enquanto |
| Layout | **A faixa preta do tipo (ex.: "RESFRIADO • 0 a 5 °C") fica logo abaixo da VALIDADE**, não no topo |

## Abordagens consideradas

- **Impressão**: `@mmote/niimbluelib` (escolhida: B1 testada pelo mantenedor, ativa, tipada, recebe canvas, decodifica erros da impressora) × `niimbot-web-bluetooth` (validada na B1, mas um mantenedor só, sem tipos, recebe só URL de imagem, não decodifica erros). A segunda fica como reserva.
- **Interface**: React (escolhida: mais fácil achar quem mantenha) × TypeScript puro (mais leve, mas o estado do formulário e das 3 telas ficaria mais trabalhoso de manter).
- **Hospedagem**: GitHub Pages (escolhida) × Netlify (projetos novos privados por padrão; plano grátis pausa sites quando acabam os créditos).

## Restrições técnicas descobertas

- **Área imprimível: 48 mm.** A cabeça da B1 tem 384 pontos. Canvas padrão **384 × 240 px** (50 × 30 mm de etiqueta, 48 × 30 mm impressos). Largura/altura configuráveis.
- A B1 não imprime a última linha de pixels (niimbluelib #29): manter 2 linhas em branco no rodapé.
- O codificador da biblioteca imprime qualquer pixel que não seja branco puro: fundo branco + limiarização (luminância < 140 → preto).
- Rolos sem chip RFID original NIIMBOT saem quase em branco.
- `@mmote/niimbluelib` travada em **0.49.1** exata (a 0.50 do GitHub quebra a API). Densidade 1–5, padrão 3 (passar sempre explícito; o padrão da biblioteca é 2). Cópias = `quantity` do `printPage`.
- Reconexão sem a lista de dispositivos só funciona com o app aberto; ao reabrir, "Conectar" + escolher a B1 (getDevices() está atrás de flag no Chrome Android).
- Apps Script: só GET e POST `text/plain` sem cabeçalhos extras (evita CORS preflight); LockService nas gravações; respostas sempre JSON.
- Datas no fuso `America/Sao_Paulo`, independentemente do fuso do celular. Na etapa (a) bastou o `Intl.DateTimeFormat` nativo (só o "agora" precisa de fuso; a soma de dias é feita no calendário), então date-fns ficou de fora.

## Bibliotecas

React + TypeScript + Vite · @mmote/niimbluelib 0.49.1 · @fontsource/roboto-condensed · vite-plugin-pwa · Vitest.

## Estrutura

```
apps-script/Code.gs
src/telas/        NovaEtiqueta, Impressora, Configuracoes
src/componentes/  BuscaItem, BotoesTipo, Responsavel, Copias, Previa
src/dominio/      validade.ts (+ testes), datas.ts
src/etiqueta/     desenhar.ts (canvas → 1 bit), png.ts
src/impressora/   b1.ts (adaptador da biblioteca), erros.ts (pt-BR)
src/dados/        api.ts, cache.ts, fila.ts
.github/workflows/deploy.yml · README.md
```

## Fluxo de dados

Planilha ⇄ Apps Script (`GET ?acao=dados`, `POST {acao:"addItem"|"addMembro"}` com LockService e deduplicação por nome normalizado) ⇄ localStorage do celular (os dados são poucos KB; dispensou o idb-keyval) (última cópia + fila de gravações) → formulário → `desenhar.ts` produz os bits 1-bit usados na prévia, no PNG e na B1. Imprimir nunca espera a internet. A fila sincroniza ao abrir, ao voltar a conexão e em "Sincronizar agora".

**Validade** = data de manipulação + N dias, N = prazo do item para o tipo → senão `dias_padrao` do tipo (aba Config) → senão campo obrigatório em destaque. Sempre editável. Só a data (dd/mm/aaaa).

## Layout da etiqueta (384 × 240 px)

```
┌────────────────────────────────┐
│ FRANGO DESFIADO                │  até 2 linhas, fonte diminui para caber
│ Manip.: 24/11/2026 14:30       │
│ VALIDADE: 27/11/2026           │  maior e em negrito
│▓ RESFRIADO • 0 a 5 °C ▓▓▓▓▓▓▓▓▓│  faixa preta, texto branco
│ Resp.: Ana                     │
└────────────────────────────────┘
```

## Etapas

- **(a)** Formulário + prévia + PNG + testes da validade (dados de exemplo locais).
- **(b)** Impressão Bluetooth (teste do dono com a B1 e um Android).
- **(c)** Planilha (Apps Script) + cache offline + fila.
- **(d)** PWA + GitHub Pages + README.

## Escolhas do construtor (podem ser corrigidas)

- Itens e equipe só são adicionados pelo app; editar/desativar direto na planilha.
- Nome repetido cadastrado offline reaproveita o existente.
- Planilha numa conta @gmail.com (Workspace pode bloquear o acesso "Qualquer pessoa").
