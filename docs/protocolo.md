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
| `height` | `height`, `empty?` | A altura do conteúdo em px. `empty: true` esconde o painel fora do editor. O SDK manda sozinho a cada mudança. |
| `send` | `data`, `to?` | Um dado. Sem `to`, vai ao host. Com `to`, o host leva a outra página do mesmo addon: o id de um painel, `"panels"` (todos), `"background"` ou `"interface"`. |
| `request` | `id`, `name`, `data?` | Um pedido ao host. A resposta volta com o mesmo `id`. |

### De cima para a página

| `type` | Campos | Para quê |
| --- | --- | --- |
| `init` | `addon`, `panel`, `role`, `theme`, `state` | A resposta ao `ready`. `role` é `panel`, `background` ou `interface`. |
| `theme` | `theme` | As variáveis do tema; o SDK aplica no `<html>` e tira as do tema anterior. |
| `state` | `state` | `{ editing, visible, scale, opacity, preview }`. `preview` é a cópia da prévia no cartão de opções: pode mostrar dados de exemplo. |
| `data` | `data`, `from?` | Um dado do host (`from: "host"`) ou de outra página do addon (`from`: o id do painel, `background` ou `interface`). |
| `reply` | `id`, `ok`, `data?`, `error?` | A resposta a um `request`. |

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

## Motor ↔ host

### Do host para o motor

| `type` | Campos | Para quê |
| --- | --- | --- |
| `configure` | `panels`, `theme`, `layout`, `shortcuts?` | Os painéis instalados (`InstalledPanel`: chave `addon/painel`, endereço absoluto, permissões), o tema, o layout guardado (texto JSON ou `null`) e os atalhos para mostrar no editor. |
| `theme` | `theme` | Troca o tema. |
| `mode` | `editing`, `hidden` | Abre/fecha o editor e esconde/mostra tudo. Os atalhos são do host: ele ouve a tecla e manda o modo. |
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
