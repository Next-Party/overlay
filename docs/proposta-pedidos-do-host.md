# Proposta: o conjunto de pedidos do host numa versão só

Status: proposta (07/12/2026), sem código. Completa o [protocolo](protocolo.md).

## Por que

O app de Windows ganhou uma versão nova a cada recurso de jogo. Cada jogo virou código próprio dentro do app:

| Versões | Motivo | Código no app |
| --- | --- | --- |
| 0.4.3, 0.4.4 | party do Valorant e do League | `valorant/riot-local.ts`, `league/party.ts` (API local da Riot pelo `lockfile`) |
| 1.0.3, 1.0.10 | jogo detectado, jogo fora da lista | `presence/` (`tasklist` a cada 15 s) |
| 1.0.6 | addon do WoW | `wow/` (instala o addon Lua e lê o SavedVariables) |
| 1.0.13, 1.0.14 | EVE: logs de chat e do jogo, atalhos, troca de cliente | `eve/` (`chat-logs`, `game-logs`, `client-switcher`) |
| 1.0.15-beta.1 a beta.3 | sobreposição dos addons v2 | `addon-overlay.ts`, `addon-pages.ts` |
| próxima | o Contas listar as janelas do EVE | `game.windows.list` |

A sobreposição é a parte do host que ainda está amadurecendo (mouse, foco, tela cheia). Ela continua pedindo versão
até estabilizar, e isso é esperado. O resto é o problema: cada recurso de jogo é código sob medida, com o nome do
jogo, dentro do app. A proposta troca isso por poucos pedidos genéricos, cada um com permissão no manifesto, que
qualquer addon (inclusive de terceiros) usa sem o app mudar.

## Regras que não mudam

- Nada toca no cliente do jogo: sem ler memória, sem injetar código, sem mandar tecla ou clique, sem recortar ou
  ampliar a tela dele (regra da CCP e da Riot; vale para todos os jogos).
- O código que roda no Windows só chega pelo instalador assinado. O addon é página; o app atende pedidos.
- Todo caminho, executável ou porta que um pedido usa vem **declarado no manifesto** e aparece na tela de
  instalação. O app recusa o que estiver fora do declarado.

## O conjunto proposto

### 1. `game.files`: ler arquivos que o jogo grava (substitui `eve/chat-logs`, `eve/game-logs` e a leitura do `wow/`)

O manifesto declara as pastas e os padrões de nome, com as variáveis do Windows:

```json
"files": [
  { "id": "chat", "path": "%DOCUMENTS%/EVE/logs/Chatlogs", "match": "*.txt", "encoding": "utf-16le" },
  { "id": "game", "path": "%DOCUMENTS%/EVE/logs/Gamelogs", "match": "*.txt" },
  { "id": "saved", "path": "{gameRoot}/_retail_/WTF/Account/*/SavedVariables", "match": "NextParty.lua" }
]
```

| Pedido | O que faz |
| --- | --- |
| `game.files.list {id}` | Os arquivos da pasta declarada, com tamanho e data. |
| `game.files.read {id, name, from?}` | O conteúdo, ou só o que cresceu desde `from` (para logs). Teto por leitura. |
| `game.files.watch {id}` / `unwatch` | Avisa quando um arquivo muda ou nasce. |
| `game.files.folder {id, choose?}` | A pasta real; com `choose`, a pessoa escolhe outra (o que `game.chatLogs.folder` faz hoje). |

Permissão `game.files`, com a lista de pastas na tela de instalação. Só leitura, e nunca fora de pasta declarada.
O parsing do log passa para o addon. É isso que hoje força versão: cada formato novo de log é código novo no app.

### 2. `game.addonFiles`: instalar arquivos do addon dentro da pasta do jogo (substitui a instalação do `wow/`)

| Pedido | O que faz |
| --- | --- |
| `game.addonFiles.install {target}` | Copia o pacote que o próprio addon publica (com hash no manifesto) para a pasta declarada, como `Interface/AddOns/NextParty`. |
| `game.addonFiles.status {target}` | Instalado ou não, versão, pasta. |

Permissão `game.addonFiles`, só na subpasta declarada e só com o pacote do mesmo manifesto. É escrita, então fica
separada e mais visível na instalação.

### 3. `game.process`: o jogo está aberto, na frente, fechou (substitui parte do `presence/`)

| Pedido | O que faz |
| --- | --- |
| `game.process.state` | Para cada executável do manifesto: aberto, desde quando, na frente ou não. |
| `game.process.watch` / `unwatch` | Avisa quando abre, fecha ou vem para a frente. |

Permissão `game.process`. Só os executáveis do manifesto, nunca a lista de todos os programas do PC.

### 4. `game.windows`: completar o que existe

Já existem `open`, `close` e `list`. Faltam, em formato genérico (hoje são do EVE):

| Pedido | O que faz |
| --- | --- |
| `game.windows.list` | Devolver também um `id` estável, o título e o retângulo, para qualquer jogo do manifesto. |
| `game.windows.focus {id}` | Trazer uma janela para a frente (o que a troca de clientes faz hoje). |
| `game.windows.watch` / `unwatch` | Avisar quando uma janela do jogo abre, fecha ou troca de título. |

### 5. `game.localApi`: a API local que o próprio cliente do jogo oferece (a parte de consulta de `valorant/` e `league/`)

O manifesto declara o arquivo da credencial e os caminhos permitidos:

```json
"localApi": {
  "lockfile": "{gameRoot}/lockfile",
  "allow": ["GET /lol-gameflow/v1/session", "GET /lol-lobby/v2/lobby"]
}
```

| Pedido | O que faz |
| --- | --- |
| `game.localApi.request {method, path}` | O app lê o `lockfile`, chama `https://127.0.0.1:{porta}` com a senha e devolve a resposta. A senha nunca vai ao addon. |

Permissão `game.localApi`, só consulta (GET) e só nos caminhos listados: o app recusa qualquer outro método. Decidido em 07/12/2026; criar ou entrar na party pela API fica de fora. A party do League e do Valorant (gerar e
apagar código, fechar, entrar, aceitar convite) continua como recurso do próprio app, fora dos addons: mudar o cliente
do jogo a partir de código de terceiros não entra. Um addon pode só mostrar o estado (em partida, modo, quantos no grupo). É a API que o cliente da Riot expõe na máquina e
que as ferramentas de terceiros já usam.

### 6. `notify` e `system`: o que falta para o addon falar com a pessoa

| Pedido | Permissão | O que faz |
| --- | --- | --- |
| `notify.toast {title, body}` | `notify` | Notificação do Windows, com o ícone do NextParty e o nome do addon. |
| `notify.sound` | (já existe) | Os sons do app. |
| `system.openUrl {url}` | nenhuma | Abre no navegador padrão, só `https:`. |

### O que já existe e fica

`shortcuts.*`, `clipboard.*` (só no atalho), `overlay` e `overlay.interact`, `shared.*`, `realtime.*`, `voice.subscribe`
e `api`. A área de transferência continua presa ao atalho: não entra leitura livre.

### O que fica de fora de propósito

- Captura ou leitura da tela do jogo, OCR: proibido pelas regras dos jogos.
- Mandar tecla, clique ou texto ao jogo: idem.
- Executar programa, ler arquivo fora das pastas declaradas, rede local além da `localApi` declarada.
- Ler a memória ou a lista de processos de outros programas.

## Como migra

1. **Uma versão do app** (1.1.0) com os seis grupos acima, mantendo os pedidos de hoje. Os módulos `eve/`, `wow/`,
   `league/` e `valorant/` passam a ser chamados pelos pedidos genéricos por baixo, sem mudar o que a pessoa vê.
2. **O kit** ganha os pedidos, as permissões e os campos `files`, `addonFiles`, `localApi` e `executables` no
   manifesto, com o validador conferindo caminhos e padrões.
3. **Os addons** passam aos pedidos genéricos um de cada vez. O addon pergunta se o pedido existe (como o Contas faz
   hoje) e esconde o recurso num app antigo, então não há data marcada para ninguém.
4. Quando nenhum addon usar mais os pedidos antigos, eles saem numa versão futura.

## A atualização

O atualizador já baixa a versão nova em segundo plano (`autoDownload`) e a instala ao fechar o app
(`autoInstallOnAppQuit`). A versão que ainda for necessária (a da sobreposição, por exemplo) chega sem a pessoa
fazer nada além de fechar e abrir o app.

## Para decidir

1. ~~O `game.localApi` começa só com GET?~~ Decidido: só consulta (GET).
2. O `game.addonFiles` entra agora ou só quando houver um segundo jogo com addon dentro do jogo (hoje só o WoW)?
3. Os nomes acima, que vão para o protocolo público.
