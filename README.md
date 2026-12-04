# Etiquetas de Cozinha

App para criar e imprimir etiquetas de alimentos manipulados/armazenados (boas práticas, RDC ANVISA 216/2004) na impressora térmica **NIIMBOT B1**, direto do celular Android pelo Bluetooth. Funciona sem login, em vários celulares ao mesmo tempo, e continua abrindo e imprimindo sem internet.

```
┌────────────────────────────────┐
│ FRANGO DESFIADO                │
│ Manip.: 24/11/2026 14:30       │
│ VALIDADE: 27/11/2026           │
│▓ RESFRIADO • 0 a 5 °C ▓▓▓▓▓▓▓▓▓│
│ Resp.: Ana                     │
└────────────────────────────────┘
```

- **Celular:** Android com **Google Chrome** (o Bluetooth para sites não existe no iPhone; lá dá para usar só o "Baixar PNG").
- **Impressora:** NIIMBOT B1 com rolo **original NIIMBOT 50 × 30 mm** (sem o chip do rolo, a etiqueta sai quase em branco). A B1 imprime no máximo 48 mm de largura.
- **Dados:** uma planilha Google (abas Itens, Equipe e Config) ligada por um Google Apps Script.
- **Prazos:** os valores iniciais da aba Config (Resfriado 3 dias, Congelado 30 dias) são só referência. **Confirme com a nutricionista/Vigilância Sanitária.**

---

## 1. Rodar no computador

1. Instale o **Node.js LTS** (uma vez) e depois **feche e abra o PowerShell de novo** (senão ele ainda não acha o Node):
   ```powershell
   winget install --id OpenJS.NodeJS.LTS -e
   ```
2. Na pasta do projeto, instale as dependências (uma vez):
   ```powershell
   npm.cmd install
   ```
3. Rode o app:
   ```powershell
   npm.cmd run dev
   ```
   Abra **http://localhost:5173** no Chrome. Em `localhost` o Bluetooth funciona se o computador tiver Bluetooth.

> No PowerShell do Windows use **`npm.cmd`**: o `npm` sozinho costuma ser bloqueado pela política de scripts do Windows ("a execução de scripts foi desabilitada neste sistema").

Outros comandos:

| Comando | Para quê |
|---|---|
| `npm.cmd test` | Testes automáticos (validade, desenho da etiqueta, impressão, planilha) |
| `npm.cmd run build` | Gera a versão de publicação na pasta `dist/` |
| `npm.cmd run preview` | Abre a versão de `dist/` (para testar o modo offline) |

## 2. Publicar com HTTPS (GitHub Pages)

O Bluetooth do navegador só funciona em endereço **https://**. O GitHub Pages dá isso de graça.

1. Crie uma conta em [github.com](https://github.com) e um repositório **público** chamado `etiquetas-cozinha`, vazio (sem README).
   O nome faz parte do endereço do app; **não renomeie depois**, senão cada celular precisa instalar de novo.
2. Envie o código (troque `SEU-USUARIO`). Se for a primeira vez usando o git neste computador, antes informe seu nome e e-mail (aparecem no histórico do repositório público):
   ```powershell
   git config --global user.name "Seu Nome"
   ```
   ```powershell
   git config --global user.email "seu-email@exemplo.com"
   ```
   Depois:
   ```powershell
   git init -b main
   ```
   ```powershell
   git add .
   ```
   ```powershell
   git commit -m "Primeira versão do app de etiquetas"
   ```
   ```powershell
   git remote add origin https://github.com/SEU-USUARIO/etiquetas-cozinha.git
   ```
   ```powershell
   git push -u origin main
   ```
3. No GitHub, no repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Na aba **Actions**, rode o workflow "Publicar no GitHub Pages" (**Run workflow**). Quando ficar verde, o app está em:
   **https://SEU-USUARIO.github.io/etiquetas-cozinha/**
5. **Opcional — URL da planilha já embutida no app** (depois de fazer a seção 3), para nenhum celular precisar colar nada:
   **Settings → Secrets and variables → Actions → aba Variables → New repository variable**: nome `URL_PLANILHA`, valor a URL do Apps Script (termina em `/exec`). Depois rode o **Run workflow** de novo (a variável só entra numa publicação nova).
   ⚠️ **A URL fica pública**: ela vai dentro do app publicado e aparece nos registros do repositório público, e quem a tiver consegue **acrescentar** itens e nomes na planilha (nunca apagar nem alterar). Se preferir não arriscar, pule este passo e cole a URL na tela **Config.** de cada celular.

Cada novo envio para a branch `main` roda os testes e publica sozinho. Se algum teste falhar, nada é publicado.

> Usa domínio próprio ou o repositório `SEU-USUARIO.github.io`? Então o endereço não tem `/etiquetas-cozinha/`: troque, em `.github/workflows/deploy.yml`, a linha `BASE_PATH` por `BASE_PATH: /`.

### Instalar nos celulares

1. Abra o endereço acima no **Chrome** do celular (não pelo navegador de dentro do WhatsApp).
2. Menu **⋮ → Instalar app** (ou **Adicionar à tela inicial**).
3. Abra uma vez com internet: o app fica guardado e passa a abrir sem internet.

**Versão nova:** o celular baixa sozinho e troca quando o app vai para o fundo (outra tela ou tela bloqueada), nunca no meio de uma impressão.

## 3. Ligar a planilha Google

Passo a passo completo, com os nomes dos menus: **[docs/planilha-apps-script.md](docs/planilha-apps-script.md)**. Resumo:

1. Crie uma planilha numa conta **@gmail.com** → **Extensões → Apps Script** → cole [`apps-script/Code.gs`](apps-script/Code.gs) → salve.
2. Rode a função **configurarPlanilha** (cria as abas e os valores iniciais) e autorize.
3. **Implantar → Nova implantação → App da Web**, executar como **Eu**, acesso **Qualquer pessoa** → copie a URL que termina em `/exec`.
4. Cole a URL na tela **Config.** de cada celular **ou** coloque na variável `URL_PLANILHA` do GitHub e publique de novo (seção 2, passo 5, que explica o risco).

Sincronização: ao abrir o app, ao voltar para ele, quando a internet volta e no botão **Sincronizar agora**. Itens e nomes salvos sem internet ficam na fila do celular e sobem depois, sem duplicar.

## 4. Conectar a B1 pela primeira vez

1. Ligue a B1 (segure o botão até a luz acender) com o rolo original encaixado.
2. No celular, ligue o **Bluetooth** e a **Localização** (o Android pede a Localização para achar aparelhos Bluetooth).
3. No app: aba **Impressora → Conectar impressora** → escolha na lista o nome que começa com **B1**. Não precisa parear nas configurações do Android.
4. Toque em **Imprimir etiqueta de teste** e confira se a moldura saiu inteira. Se sair clara ou escura demais, ajuste a **densidade** (1 a 5) em **Config.**

Roteiro completo de teste com a impressora: **[docs/teste-impressao-b1.md](docs/teste-impressao-b1.md)**.

## 5. Uso no dia a dia

- **Etiqueta repetida em 3 toques:** toque no item nos **recentes** (ou busque) → confira a prévia → **IMPRIMIR**. O tipo é o da última etiqueta daquele item (ao buscar um item, vem o tipo padrão do cadastro), a hora de manipulação é "agora" e o responsável é o último usado no celular.
- **Validade:** manipulação + prazo do item para aquele tipo; sem prazo no item, usa o padrão do tipo (aba Config); sem nenhum prazo, o campo fica em vermelho e precisa ser preenchido. Sempre dá para mudar à mão.
- **Vários celulares, uma B1:** a impressora aceita um celular por vez. Depois de 3 minutos sem imprimir (ajustável em Config.), o celular solta a B1 sozinho; ou toque em **Liberar impressora**. Ao imprimir de novo, ele reconecta sem pedir nada enquanto o app estiver aberto.
- **Depois de fechar o app**, o Chrome pede para escolher a B1 na lista outra vez (é uma regra do Chrome no Android).
- **Plano B:** **Baixar PNG** e imprimir pelo app oficial da Niimbot.

## 6. Como o projeto é organizado

```
apps-script/Code.gs        Backend na planilha (colar no Apps Script)
docs/                      Plano, passo a passo da planilha e roteiro de teste da B1
scripts/gerar-icones.ps1   Gera os ícones PNG do app
src/dominio/               Datas (fuso de São Paulo), validade, busca, tipos — com testes
src/etiqueta/              Desenho da etiqueta em preto e branco (384 × 240 pontos), PNG, etiqueta de teste
src/impressora/            Conexão e impressão na B1 (@mmote/niimbluelib 0.49.1) e mensagens de erro em português
src/dados/                 Leitura/gravação na planilha, cópia offline e fila de gravações
src/telas/                 Etiqueta, Impressora, Configurações
.github/workflows/         Publicação automática no GitHub Pages
```

A biblioteca da impressora está **travada na versão 0.49.1** de propósito: a versão seguinte muda a forma de usar. Antes de atualizar, leia o CHANGELOG dela e rode o roteiro de teste com a B1.
