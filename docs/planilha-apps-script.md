# Como ligar o app à planilha Google

Leva uns 10 minutos e é feito uma vez só. Use uma conta **@gmail.com** (em contas Google Workspace o administrador pode bloquear o acesso "Qualquer pessoa", que o app precisa).

## 1. Criar a planilha

1. Abra o [Google Planilhas](https://sheets.google.com) e crie uma planilha em branco.
2. Dê um nome, por exemplo **Etiquetas cozinha**.

## 2. Colar o script

1. Na planilha: menu **Extensões → Apps Script**.
2. Apague tudo o que estiver no arquivo `Code.gs` e cole o conteúdo inteiro de [`apps-script/Code.gs`](../apps-script/Code.gs).
3. Clique no ícone de disquete (**Salvar projeto**).

## 3. Criar as abas (rodar uma vez)

1. Na barra de cima do editor, escolha a função **configurarPlanilha** e clique em **Executar**.
2. O Google pede autorização (é o seu próprio script):
   **Revisar permissões** → escolha sua conta → aparece "O Google não verificou este app" → **Avançado** → **Acessar (nome do projeto) (não seguro)** → **Permitir**.
3. O registro de execução mostra "Planilha pronta". Volte à planilha: as abas **Itens**, **Equipe** e **Config** foram criadas.

Pode rodar `configurarPlanilha` de novo sem medo: ela só cria o que falta.

## 4. Preencher

**Config** (já vem preenchida; **confirme os prazos com a nutricionista/Vigilância Sanitária**):

| tipo | faixa_temperatura | dias_padrao |
|---|---|---|
| Resfriado | 0 a 5 °C | 3 |
| Congelado | -18 °C ou menos | 30 |
| Temperatura ambiente | Temp. ambiente | *(vazio: obriga digitar a validade)* |

**Itens** — uma linha por preparo:

| coluna | o que escrever |
|---|---|
| descricao | Nome como deve sair na etiqueta (ex.: Frango desfiado) |
| tipo_padrao | Resfriado, Congelado, Temperatura ambiente, ou vazio |
| dias_resfriado / dias_congelado / dias_ambiente | Prazo em dias deste item naquele tipo, **só o número** (ex.: `2`; "2 dias" também serve). Vazio = usa o `dias_padrao` da aba Config. Texto que o app não entende faz ele pedir a validade na hora de imprimir |
| ativo | VERDADEIRO ou vazio = aparece no app; FALSO = some do app |

**Equipe**: `nome` e `ativo` (mesma regra).

Itens e nomes salvos pelo app (botões "Salvar no cadastro" e "Salvar na equipe") entram sozinhos no fim dessas abas.

## 5. Publicar como Web App

1. No editor do Apps Script: **Implantar → Nova implantação**.
2. Na engrenagem de "Selecionar tipo", escolha **App da Web**.
3. Preencha:
   - Descrição: `Etiquetas`
   - Executar como: **Eu** (seu e-mail)
   - Quem pode acessar: **Qualquer pessoa**
4. **Implantar** e copie a **URL do app da Web** (começa com `https://script.google.com/macros/s/` e termina em `/exec`).

## 6. Colar a URL no app

Em **cada celular**: aba **Config.** → **Planilha (Google Sheets)** → cole a URL → **Sincronizar agora**.
Deve aparecer "Última sincronização: (data e hora)" e os itens da planilha passam a aparecer na busca.

## Depois

- **Mudou algo na planilha?** Os celulares pegam a mudança ao abrir o app, ao voltar para ele ou em **Sincronizar agora**.
- **Sem internet:** o app usa a última cópia guardada no celular. Itens e nomes novos ficam esperando e sobem quando a internet volta (a tela Config. mostra quantos estão esperando).
- **Atualizar o script sem mudar a URL:** cole o código novo, salve e use **Implantar → Gerenciar implantações → lápis (editar) → Versão: Nova versão → Implantar**. Não use "Nova implantação" de novo: ela cria outra URL e todos os celulares teriam de trocar.

## Problemas comuns

| Mensagem no app | O que fazer |
|---|---|
| "Não deu para falar com a planilha… acesso 'Qualquer pessoa'" | Confira se a URL é a do passo 5 (termina em `/exec`) e se "Quem pode acessar" está como **Qualquer pessoa**. |
| "Falta a aba …" | Rode `configurarPlanilha` (passo 3). |
| "Endereço inválido" | Copie a URL do app da Web, não a do editor nem a de teste (`/dev`). |
| "A aba … está sem a coluna …" | Alguém mudou o nome de uma coluna na linha 1. Volte ao nome exato (tudo minúsculo, com `_`). Enquanto isso o app continua com a última cópia boa. |

**Segurança:** não há login. Quem tiver a URL consegue **acrescentar** itens e nomes (o script nunca apaga nem altera linhas). Embutir a URL no app publicado (variável `URL_PLANILHA`, README seção 2) deixa a URL pública; colar em cada celular mantém a URL só nos aparelhos.
