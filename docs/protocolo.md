# O protocolo

Três partes conversam por mensagens (`postMessage`, ou a ponte de um app):

```
 host (o programa que hospeda)
  ├── motor (a página transparente sobre o jogo)
  │     └── painéis dos addons (um iframe isolado cada)
  ├── página de fundo de cada addon (escondida)
  └── interface de cada addon (onde o host quiser)
```

Toda mensagem é um objeto com `overlay: 1` e `type`. Versão nova do protocolo muda o número: quem fala a 1 ignora a 2
em vez de entender errado. Cada lado só aceita os tipos da sua direção, com os campos certos; o resto é ignorado em
silêncio. Os tipos estão em [`packages/kit/src/protocolo.ts`](../packages/kit/src/protocolo.ts).

## Página do addon ↔ quem a hospeda

Vale para o painel (com o motor) e para a página de fundo e a interface (com o host). O SDK é o mesmo:
`connectPanel()` de `@overlay/kit/painel`.

### Da página para cima

| `type` | Campos | Para quê |
| --- | --- | --- |
| `ready` | — | "Carreguei." Repete a cada 250 ms até o `init` chegar. Não leva nada. |
| `height` | `height`, `empty?`, `width?` | A altura do conteúdo em px. `empty: true` esconde o painel fora do editor. O SDK manda sozinho a cada mudança, e altura zero vai como `empty: true`. Com `connectPanel({ autoWidth: true })`, vai junto `width`, a largura que o conteúdo pede sem quebrar linha: o motor abre o painel exatamente nela (o piso é a barra de título inteira; o teto, 60% da tela) até a pessoa escolher outra pela borda. Motor antigo ignora o campo. |
| `send` | `data`, `to?` | Um dado. Sem `to`, vai ao host. Com `to`, o host leva a outra página do mesmo addon: o id de um painel, `"panels"` (todos), `"background"` ou `"interface"`. |
| `request` | `id`, `name`, `data?` | Um pedido ao host. A resposta volta com o mesmo `id`. |
| `closable` | `closable` | O painel sabe fechar (um que abre pelo atalho, como o mercado): o X do cabeçalho do card passa a fechar o painel em vez de tirá-lo da tela. O SDK manda sozinho com o `onClose`. Só no painel. |

### De cima para a página

| `type` | Campos | Para quê |
| --- | --- | --- |
| `init` | `addon`, `panel`, `role`, `theme`, `state` | A resposta ao `ready`. `role` é `panel`, `background` ou `interface`. |
| `theme` | `theme` | As variáveis do tema; o SDK aplica no `<html>` e tira as do tema anterior. |
| `state` | `state` | `{ editing, visible, scale, opacity, preview, options? }`. `preview` é a cópia da prévia no cartão de opções: pode mostrar dados de exemplo. `options` traz o valor de cada opção que o painel declarou em `settings` no manifesto (já com os padrões). |
| `data` | `data`, `from?` | Um dado do host (`from: "host"`) ou de outra página do addon (`from`: o id do painel, `background` ou `interface`). |
| `reply` | `id`, `ok`, `data?`, `error?` | A resposta a um `request`. |
| `close` | — | Clicaram no X do cabeçalho do card: o painel fecha do jeito dele (o ouvinte do `onClose`). |

```ts
import { connectPanel } from "@overlay/kit/painel";

const panel = connectPanel({ allowedOrigins: ["https://motor.example"] });
panel.onState((state) => render(state.preview ? exemplo : dados));
panel.onData((data, from) => mostrar(data));
const hora = await panel.request("hora");
panel.send({ contagem: 3 }, "notas"); // da página de fundo para o painel "notas"
```

A página de fundo é a mesma coisa sem tela: `connectPanel({ autoHeight: false })`, e o vigia manda o que achar aos
painéis e à interface pelo `send` com `to`.

### Partilha entre addons

Dois pedidos o próprio kit do host atende, sem passar pelo `onRequest` de quem hospeda:

| `name` | `data` | O que faz |
| --- | --- | --- |
| `shared.publish` | `{ key, value }` | Publica `value` na chave. Recusado se a chave não está em `shares` do manifesto. |
| `shared.listen` | `{ key }` | Assina a chave. Recusado se ela não está em `listens`. A resposta traz `{ value }` com o último valor, ou `null`. |

Cada publicação chega a quem assinou como `data` com `from: "shared:<chave>"`, só nos addons do mesmo `game`. O SDK
esconde isso: `panel.share(chave, valor)` e `panel.onShared(chave, ouvinte)`, e os ouvintes do `onData` não recebem
as partilhas.

```ts
panel.share("eve.intel-systems", ["Jita", "Perimeter"]); // no addon que declarou em shares
panel.onShared("eve.intel-systems", (sistemas) => marcar(sistemas)); // no que declarou em listens
```

### Pedidos que um host atende

Estes são os nomes que os addons de jogo usam hoje, com a permissão que o host exige. A mesma tabela está em
[`packages/kit/src/pedidos.ts`](../packages/kit/src/pedidos.ts) (`requestPermissions`), para o host e o app que o
envolve conferirem com a mesma lista; nome fora dela é recusado. Os avisos que o host manda depois (uma tecla apertada, um evento do
servidor) chegam como `data` com `from: "host"` e um campo `kind`.

| `name` | `data` | Permissão | O que devolve ou avisa |
| --- | --- | --- | --- |
| `app` | — | — | `{ insideApp, version, overlay }`: se a página está num app, a versão dele e se ele tem a janela sobre o jogo. |
| `user` | — | — | `{ id, communities, providers, modules }`: quem é a pessoa e o que ela tem. |
| `user.channel` | `{ channelId }` | — | `{ name }` da sala de voz. |
| `locale` | — | — | O idioma (`pt-BR`, `en`, `es`); a troca chega como `{ kind: "locale", locale }`. |
| `api` | `{ method, path, body? }` | — | A resposta da API do host. Só os caminhos que o host liberou para addons; o resto é recusado. |
| `realtime.subscribe` | `{ event }` | — | Avisos `{ kind: "realtime", event, payload }` dos eventos que o host liberou. |
| `realtime.addonSend` | `{ channelId, applicationId, payload }` | — | Repassa à sala de voz; `true` se saiu. |
| `voice.subscribe` | — | — | O estado da voz agora; a mudança chega como `{ kind: "voice", state }`. |
| `notify.sound` | — | — | Toca o som de aviso do host. |
| `account.connectEveStandings` | — | — | Abre a autorização dos standings do EVE pelo host; `{ params }` na volta, ou `null`. |
| `shortcuts.get` / `shortcuts.set` | `{ id, accelerator }` | `shortcuts` | Os atalhos que a pessoa guardou no host, e a troca de um. |
| `shortcuts.recording` | `{ recording }` | `shortcuts` | Pausa os atalhos do host enquanto a pessoa grava um. |
| `shortcuts.listen` / `shortcuts.stop` | `{ id }` | `shortcuts` | Liga um atalho que o addon declarou em `shortcuts` no manifesto. A tecla é a que a pessoa escolheu no host (ou a padrão do manifesto), e trocar a tecla não exige pedir de novo. Cada aperto chega como `{ kind: "shortcut", id }`. A forma antiga, `{ kind, accelerators }`, vale para os atalhos que o host já tinha. |
| `clipboard.listen` / `clipboard.stop` | `{ accelerators, auto }` | `clipboard.onShortcut` | O texto copiado a cada aperto: `{ kind: "clipboard", text, auto }`; o segundo atalho, `{ kind: "clipboard.report" }`. |
| `game.chatLogs.read` | `{ channels, game? }` | `game.chatLogs` (e `game.gameLogs` com `game`) | As linhas novas dos canais pedidos e, com `game`, os avisos do log do jogo. |
| `game.chatLogs.folder` | `{ choose? }` | `game.chatLogs` | A pasta dos logs; `choose` deixa a pessoa escolher outra. |
| `game.windows.open` / `game.windows.close` | `{ accelerators }` | `game.windows` | Abre e fecha as miniaturas das janelas do jogo. |
| `game.windows.list` | — | `game.windows` | As janelas do jogo abertas agora: `[{ name, front }]` (o personagem do título e se é a da frente). Só lê; nada da memória do jogo. |
| `game.files.roots` | `{ choose? }` | `game.files` | As pastas do jogo neste PC (`{game}` das pastas do manifesto): `[{ id, path, label }]`. Com `choose`, a pessoa escolhe mais uma. |
| `game.files.list` | `{ folder, root }` | `game.files` | Os arquivos da pasta declarada que casam com `match`: `[{ name, size, modified }]`. Com `*` no caminho, o nome traz a subpasta. |
| `game.files.read` | `{ folder, root, name, from? }` | `game.files` | O texto do arquivo (UTF-8), ou só o que cresceu desde `from`: `{ text, size }`. Vale também na pasta de escrita (o addon confere o que instalou). |
| `game.files.write` | `{ folder, root, name, text }` | `game.addonFiles` | Grava um arquivo do addon na pasta declarada com `access: "write"` (cria a pasta). |
| `game.files.remove` | `{ folder, root, name }` | `game.addonFiles` | Apaga um arquivo da pasta de escrita (desinstalar). |
| `overlay.interact` | `{ on }` | `overlay` | Só de painel. Com `on: true`, a sobreposição pega o mouse e o teclado (sem abrir o editor) e aparece se estava escondida; `on: false` devolve ao jogo. Para painel que a pessoa abre para usar, como uma busca. |

O host confere a permissão com o manifesto que **ele** instalou para aquele addon, nunca com o que a mensagem diz.

## Motor ↔ host

### Do host para o motor

| `type` | Campos | Para quê |
| --- | --- | --- |
| `configure` | `panels`, `theme`, `layout`, `shortcuts?` | Os painéis instalados (`InstalledPanel`: chave `addon/painel`, endereço absoluto, permissões), o tema, o layout guardado (texto JSON ou `null`) e os atalhos para mostrar no editor. |
| `theme` | `theme` | Troca o tema. |
| `mode` | `editing`, `hidden` | Abre/fecha o editor e esconde/mostra tudo. Escondido, o painel que estava vazio e abre depois (pelo atalho do addon) aparece mesmo assim, até ficar vazio de novo. Os atalhos são do host: ele ouve a tecla e manda o modo. |
| `data` | `panel`, `data`, `from?` | Um dado para um painel. |
| `reply` | `panel`, `id`, `ok`, `data?`, `error?` | A resposta a um pedido do painel. |

### Do motor para o host

| `type` | Campos | Para quê |
| --- | --- | --- |
| `ready` | — | "Carreguei." Repete até o `configure`. |
| `layout` | `layout` | O layout novo, em texto JSON, para o host guardar. |
| `data` | `panel`, `data`, `to?` | O `send` de um painel. |
| `request` | `panel`, `addon`, `permissions`, `id`, `name`, `data?` | O pedido de um painel. O host confere com as permissões que **ele** instalou, nunca com as que a mensagem diz. |
| `leave` | — | A pessoa saiu do editor pelo motor (Esc ou "Concluir"): o host devolve o foco ao jogo. |
| `pointer` | `over` | Fora do editor, o mouse entrou num painel (`true`) ou saiu de todos (`false`). O host deixa a janela receber o mouse só sobre os painéis, sem tirar o foco do jogo: dá para passar o mouse e clicar neles, e o resto do clique vai ao jogo. |
| `edit` | — | A pessoa clicou no botão do editor sobre o jogo: o host abre o editor, como faz o atalho de editar. |

O lado do host já vem pronto em `@overlay/kit/host`:

```ts
import { createHost, installedPanels, windowTransport } from "@overlay/kit/host";

const host = createHost({
  transport: windowTransport(iframeDoMotor.contentWindow, "https://motor.example"),
  panels: installedPanels(manifesto, urlDoManifesto),
  theme: variaveisDoTema,
  shortcuts: { edit: "Ctrl+Shift+O", hide: "Ctrl+Shift+H" },
  storage: { read: () => lerDoDisco(), write: (layout) => gravarNoDisco(layout) }, // sem isto: localStorage
  onRequest: ({ name, permissions }) => atender(name, permissions),
  onLeave: () => voltarAoJogo(),
});
host.setMode({ editing: true, hidden: false });
```

A página de fundo e a interface entram com `connectPage(...)` e `host.attachPage(...)`.

O layout guarda, por painel, `x` e `y` em frações de 0 a 1 do espaço livre, o tamanho (60–200%), a opacidade
(10–100%), se está visível e se está travado. Fração e não pixel: o mesmo layout vale em qualquer resolução.

## Origens e isolamento

- **Cada painel num iframe com `sandbox`.** Painel de outra origem ganha `allow-scripts allow-same-origin`: continua
  isolado do motor pela política de mesma origem, guarda a própria origem (armazenamento e chamadas dele) e o motor
  pode mandar mensagem só para ela. Painel da mesma origem do motor ganha só `allow-scripts`, nunca
  `allow-same-origin`: com os dois juntos na mesma origem, a página poderia tirar o próprio sandbox e mexer no motor.
  Ela roda com origem opaca (`"null"`).
- **Destino sempre explícito.** O motor manda a cada painel só na origem dele; `"*"` só para painel de origem opaca,
  que não tem nome para pôr no destino. O SDK do painel manda o `ready` com `"*"` (ainda não sabe quem o hospeda, e a
  mensagem não leva nada); depois do `init`, só para a origem que mandou o `init`.
- **Remetente conferido.** Toda mensagem só vale se vier da janela esperada **e** com a origem esperada. Do painel
  de outra origem, a origem dele; do painel opaco, `"null"`; do host, a origem do primeiro `configure` (ou a de
  `?host=<origem>` no endereço do motor, se houver).
- **`allowedOrigins`.** O addon publicado deve passar ao `connectPanel` as origens dos motores e hosts que conhece;
  sem a lista, vale a primeira que mandar o `init`.
- **O motor numa origem só dele.** Como painel de outra origem ganha `allow-same-origin`, um endereço que
  redirecionasse para a origem do motor rodaria lá sem sandbox. O motor não pode dividir a origem com conteúdo de
  terceiros.
- **Painel da mesma origem e script de módulo.** Com origem opaca, `<script type="module">` precisa de CORS para
  `Origin: null` no servidor do motor. Por isso o `npm run dev` libera `null`; em produção, prefira publicar os
  painéis em outra origem.
- **Tema só pinta.** As variáveis passam por um filtro dos dois lados: só `--nome` com valor sem `url()`, `@import`,
  chaves ou escapes.
- **Dados só dentro do addon.** O host leva `send` com `to` só entre páginas do mesmo addon.

## No app (sem página-mãe)

Quando o motor abre direto numa janela do app (Electron, por exemplo), o preload expõe `window.overlayBridge` com
`send(message)` e `listen(listener)`. O motor usa a ponte no lugar do `postMessage`, e o app confere quem é quem do
lado dele. As mensagens são as mesmas.

O mesmo vale para a interface e a página de fundo de um addon que o app abre numa janela própria: sem página-mãe e sem
quem a abriu, o `connectPanel` usa a ponte se ela existir. O app sabe de que addon é a janela (foi ele que abriu, na
origem do addon) e confere a permissão de cada pedido antes de passá-lo adiante.

O conjunto de pedidos que deve substituir os pedidos de jogo sob medida está em [proposta-pedidos-do-host.md](proposta-pedidos-do-host.md) (proposta, sem código).
