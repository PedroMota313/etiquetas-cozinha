# Roteiro de teste — impressão na NIIMBOT B1 (etapa b)

O Bluetooth do navegador só funciona em **endereço seguro** (https:// ou `localhost`).

**Depois de publicado** (README, seção 2): abra `https://SEU-USUARIO.github.io/etiquetas-cozinha/` no Chrome do celular e pule direto para o roteiro.

Antes de publicar, há dois jeitos de testar:

## Jeito 1 — no computador (se ele tiver Bluetooth)

1. No PowerShell, dentro da pasta do projeto: `npm.cmd run dev`
2. Abra **http://localhost:5173** no **Google Chrome** do computador (Edge também serve).
3. Siga o roteiro abaixo.

## Jeito 2 — no celular Android, pela rede Wi-Fi

1. No computador: `npm.cmd run dev`. O terminal mostra um endereço "Network", por exemplo `http://192.168.0.15:5173`.
2. No Chrome do celular, abra `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, ative a opção, escreva esse endereço no campo e toque em **Relaunch**.
3. Abra o endereço no Chrome do celular. (Esse ajuste é só para teste; depois da etapa d o app terá https de verdade.)

## Roteiro

Antes: B1 carregada, rolo **original NIIMBOT 50 × 30 mm** encaixado (sem o chip a etiqueta sai quase em branco), Bluetooth e Localização do celular ligados.

| # | Faça | Deve acontecer |
|---|------|----------------|
| 1 | Aba **Impressora** → **Conectar impressora** | Abre a lista do Chrome; aparece um nome começando com **B1**. Ao escolher: "Conectada", nome do aparelho, bateria em barrinhas e "Rolo: X de Y etiquetas usadas". O selo no alto fica verde. |
| 2 | **Imprimir etiqueta de teste** | Sai 1 etiqueta com moldura e a palavra TESTE. Confira se a moldura saiu inteira e centralizada no papel. |
| 3 | Aba **Etiqueta**: escolha "Frango desfiado", responsável, cópias **3**, **IMPRIMIR (3)** | Saem 3 etiquetas iguais; RESFRIADO • 0 a 5 °C logo abaixo da validade, validade = hoje + 3 dias. O botão mostra "Imprimindo 1/3…". |
| 4 | Abra a tampa e toque em IMPRIMIR | Mensagem: "A tampa da impressora está aberta…". Feche e imprima de novo: funciona. |
| 5 | Tire o rolo e toque em IMPRIMIR | Mensagem sobre etiquetas acabadas / rolo não encaixado. |
| 6 | Desligue a B1 com o app aberto | Selo vira "B1 desconectada"; na aba Impressora aparece o aviso de que a conexão caiu. Ligue a B1 e toque em **Reconectar**: conecta sem abrir a lista. |
| 7 | Espere 3 minutos sem imprimir | Aviso "Impressora liberada após 3 minutos sem uso". Toque em IMPRIMIR: reconecta sozinho, sem lista, e imprime. |
| 8 | Com um celular conectado, tente conectar outro | No segundo, a B1 não aparece na lista ou, em até 15 s, aparece a mensagem de que ela pode estar com outro celular. Enquanto isso, "Baixar PNG" continua funcionando. No primeiro, toque em **Liberar impressora**; o segundo passa a conseguir. |
| 8b | Na lista do Chrome, escolha de propósito um aparelho que não é a B1 (fone, TV) | Mensagem "O aparelho escolhido não é uma impressora NIIMBOT…"; ao tocar de novo, a lista abre outra vez. |
| 9 | Feche o app (ou recarregue a página) e toque em IMPRIMIR | O Chrome abre a lista de novo (comportamento normal do Chrome no Android); escolha a B1 e a etiqueta sai. |
| 10 | Densidade 1 e 5 (Configurações) | Etiqueta mais clara / mais escura. Escolha a que ficar mais legível. |

## Se algo der errado

Anote o número do passo e a mensagem que apareceu. Se possível, no computador abra o Console do Chrome (F12) e copie as linhas vermelhas.
