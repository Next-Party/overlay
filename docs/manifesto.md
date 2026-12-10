# O manifesto de um addon

> Primeira vez? O [guia do painel](guia-do-painel.md) mostra, passo a passo, o que o addon precisa para aparecer sobre
> o jogo e o que acontece quando falta cada parte.

Todo addon entrega um `manifesto.json`. Ele diz quem o addon é, onde estão as páginas dele e o que ele pede a quem
o hospeda. O formato está em [`packages/kit/manifesto.schema.json`](../packages/kit/manifesto.schema.json) (JSON
Schema) e a regra completa em `validateManifest` ([`packages/kit/src/manifesto.ts`](../packages/kit/src/manifesto.ts)).

```json
{
  "id": "mercado",
  "name": "Mercado",
  "game": "eve-online",
  "description": "Preços dos itens nos principais mercados.",
  "version": "1.0.0",
  "interface": "index.html",
  "panels": [
    { "id": "precos", "name": "Preços", "url": "painel.html", "width": 300, "position": { "x": 0.5, "y": 0.05 } }
  ],
  "background": "fundo.html",
  "permissions": ["overlay", "shortcuts"],
  "theme": "eve"
}
```

## Campos

| Campo | Obrigatório | O que é |
| --- | --- | --- |
| `id` | sim | Único, em kebab-case (`a-z`, `0-9` e `-`, até 64). |
| `name` | sim | O nome que a pessoa vê (até 60). |
| `game` | sim | O jogo, em kebab-case (`eve-online`, `league-of-legends`). |
| `description` | sim | Uma frase (até 300). |
| `version` | sim | `1.2.3` ou `1.2.3-beta.1`. |
| `interface` | sim | A página própria do addon: tudo o que ele mostra fora do jogo (configuração, relatórios, histórico). É o que abre em "Abrir addon". |
| `panels` | sim | Os painéis sobre o jogo (até 16). Lista vazia se o addon não põe nada lá. |
| `background` | não | A página de fundo (veja abaixo). |
| `permissions` | sim | O que o addon pede ao host (veja abaixo). Lista vazia se não pede nada. |
| `theme` | não | O tema padrão, pelo id da pasta em `temas/`. A pessoa pode trocar. |
| `shares` | não | As chaves que o addon publica para os outros addons do mesmo jogo (veja abaixo). |
| `listens` | não | As chaves de outros addons do mesmo jogo que o addon quer receber. |
| `shortcuts` | não | Os atalhos de teclado do addon (veja abaixo). Pede a permissão `shortcuts`. |
| `access` | não | O que o addon lê e manda, em frases curtas (até 8, de até 160 letras), para quem instala ler antes. Completa a lista de permissões: "Consulta o câmbio no site oficial.", "Nada sai do seu PC." |
| `icon` | não | O ícone do addon (quadrado, png, svg ou webp), na origem do addon. |
| `folders` | não | As pastas do PC que o addon lê ou onde grava os arquivos dele (veja abaixo). |

Cada painel:

| Campo | O que é |
| --- | --- |
| `id` | Único no addon, em kebab-case. `background` e `interface` são reservados. |
| `name` | O nome na barra de título e no editor. |
| `url` | A página do painel. |
| `width` | A largura em px no tamanho 100% (de 40 a 2000). A altura é a que o painel informa. |
| `position` | Onde nasce: `{ "x", "y" }` em frações de 0 a 1 do espaço livre (0 = esquerda/em cima, 1 = direita/embaixo). Fração e não pixel, para valer em qualquer resolução. |
| `settings` | Opcional. As opções do painel que a pessoa ajusta no cartão de opções, ao lado da prévia (veja abaixo). |

Campo desconhecido é erro: assim um erro de digitação não passa calado.

## Opções do painel (`settings`)

O cartão de opções é **só do conteúdo**: o que o painel mostra e como (colunas, linhas, ordem, filtro, cores). O motor
mostra as opções ao lado da prévia, guarda a escolha da pessoa e manda os valores ao painel em `state.options`. O painel
só lê; a regra de negócio continua na interface do addon.

Não declare o que já é do motor: mostrar e tirar da tela, travar, recolher, lugar e tamanho ficam nos ícones em cima do
painel e nas alças; fundo, opacidade e "crescer para cima" ficam na seção **Painel**, que o motor põe no fim de todo
cartão (no fim da última aba, se houver abas).

```json
"settings": [
  { "id": "colunas", "label": "Colunas", "type": "multi", "tab": "Colunas", "default": ["perigo", "naves"],
    "max": 3, "ordered": true, "hint": "Na ordem em que foram marcadas.",
    "options": [{ "value": "perigo", "label": "Perigo" }, { "value": "corp", "label": "Corp" },
                { "value": "naves", "label": "Nave" }, { "value": "marcas", "label": "Marca" }] },
  { "id": "linhas", "label": "Linhas", "type": "range", "tab": "Linhas", "section": "Tamanho",
    "default": 5, "min": 1, "max": 20, "maxLabel": "Todas" },
  { "id": "ordem", "label": "Ordenar por", "type": "choice", "tab": "Linhas", "default": "perigo",
    "options": [{ "value": "perigo", "label": "Perigo", "hint": "O mais perigoso em cima." },
                { "value": "nome", "label": "Nome" }] },
  { "id": "destaque", "label": "Destacar perigo alto", "type": "toggle", "tab": "Estilo", "default": true },
  { "id": "cor-destaque", "label": "Cor do destaque", "type": "color", "tab": "Estilo", "default": "#ff5c5c",
    "showIf": { "id": "destaque", "value": true } }
]
```

| Tipo | Campos | O painel recebe |
| --- | --- | --- |
| `toggle` | `default` (true/false) | `true` ou `false` |
| `choice` | `options` (de 2 a 8 `{ value, label, hint? }`), `default` (um dos `value`) | o `value` escolhido |
| `range` | `min`, `max`, `default`; `step`, `unit` e `maxLabel` (o texto no máximo, ex.: "Todas") opcionais | o número, dentro de `min` e `max` |
| `multi` | `options` (de 1 a 24), `default` (lista de `value`); `max` (quantas no máximo) e `ordered` (numera na ordem marcada) opcionais | a lista de `value` marcados, na ordem em que foram marcados |
| `color` | `default` (`#rrggbb`) | a cor `#rrggbb` |

Todas têm `id` (kebab-case, único no painel), `label` (até 40 letras) e, opcionais:

- `hint` (até 160): a explicação, no (i) ao lado do nome;
- `tab` (até 20): a aba. Num painel com abas, toda opção diz a sua; a ordem das abas é a da primeira opção de cada;
- `section` (até 30): abre uma seção com esse título antes da opção;
- `showIf` (`{ "id", "value" }`): a opção só aparece quando outra, declarada **antes**, tem esse valor (`true`/`false`
  num `toggle`, um `value` num `choice`; num `multi`, quando a lista inclui o valor). Ela aparece recuada embaixo da
  outra, e o painel recebe o valor dela mesmo escondida.

No máximo 12 opções por painel; com abas, 12 por aba e 6 abas. O que é maior vai para a interface do addon. Valor
guardado que não serve mais (a escolha saiu da lista, o número passou do limite) volta ao padrão.

```ts
panel.onState((state) => {
  const segundos = state.options?.segundos !== false;
});
```

## Atalhos (`shortcuts`)

O addon declara os atalhos dele, e o host cuida do resto: mostra cada um onde a pessoa configura os atalhos (com o nome
e a tecla padrão), guarda a tecla escolhida e avisa o addon a cada aperto. Um addon novo ganha atalho só com o
manifesto, sem mudar o host nem o programa.

```json
"permissions": ["shortcuts", "overlay"],
"shortcuts": [
  { "id": "abrir", "label": { "pt-BR": "Abrir a rota no jogo", "en": "Open the Route in the Game" }, "default": "Ctrl+Alt+KeyR" }
]
```

| Campo | O que é |
| --- | --- |
| `id` | Único no addon, em kebab-case (até 40). |
| `label` | O nome (até 60), num idioma só ou por idioma, com o `pt-BR` obrigatório. |
| `default` | A tecla padrão no formato da página: modificadores (`Ctrl`, `Alt`, `Shift`, `Meta`) e o `code` do teclado (`KeyR`, `Digit1`, `F8`, `PageUp`…). Tecla comum precisa de Ctrl, Alt ou Meta; as F1 a F24 podem ir sozinhas. |

No máximo 6 por addon. Para ouvir, a página (em geral a de fundo, que vive enquanto o addon está ligado) pede:

```ts
await panel.request("shortcuts.listen", { id: "abrir" });
panel.onData((data) => {
  if ((data as { kind?: string; id?: string }).kind === "shortcut" && (data as { id?: string }).id === "abrir") abrirAEdicao();
});
```

## Endereços

`interface`, `background` e o `url` de cada painel são `https://…`, `http://localhost`/`127.0.0.1` (só para
desenvolver) ou um caminho relativo ao manifesto. `javascript:`, `data:`, `//outro-host` e endereço com usuário e
senha são recusados: rodariam fora da origem do addon.

## As três páginas

- **Painel:** o motor abre cada um num iframe isolado, sobre o jogo, no lugar e no tamanho que a pessoa escolheu.
- **Interface:** a página própria do addon. Quem hospeda escolhe como exibir: uma janela à parte, uma aba, um painel
  do próprio programa. O addon não sabe e não precisa saber.
- **Página de fundo (`background`):** uma página sem tela que o host mantém aberta e escondida enquanto o addon está
  instalado. É onde ficam os vigias, como o que lê os logs de chat a cada 2 segundos ou o que acompanha uma rota.
  Ela usa o mesmo SDK do painel (a mesma conexão com o host), só que sem tela, e manda dados aos painéis e à
  interface do mesmo addon por meio do host.

As três usam `connectPanel` de `@overlay/kit/painel`. Os dados entre elas sempre passam pelo host e nunca cruzam de
um addon para outro (veja [protocolo.md](protocolo.md)).

## Partilha entre addons do mesmo jogo

Um addon pode precisar do que outro sabe: o de rota marca os sistemas que o de intel ouviu citar; o de ameaças usa
"onde o jogador está", que o de intel acompanha. Cada addon declara o que publica e o que ouve:

```json
{ "id": "intel", "game": "eve-online", "shares": ["eve.intel-systems", "eve.around"] }
{ "id": "rotas", "game": "eve-online", "listens": ["eve.intel-systems"] }
```

- A chave tem minúsculas e números, em partes separadas por ponto ou hífen (até 64 letras, até 32 por lista).
- O host só aceita a publicação de uma chave que está em `shares` e só a entrega a quem a tem em `listens`.
- Nunca cruza de um jogo para outro, e quem instala vê nas duas listas o que sai de um addon para outro.
- Quem assina depois recebe o último valor publicado.

No código, `panel.share(chave, valor)` publica e `panel.onShared(chave, ouvinte)` recebe (veja
[protocolo.md](protocolo.md)).

## Permissões

A lista é fechada. O host nega o que não estiver no manifesto, e quem instala vê a lista antes.

| Permissão | O que lê |
| --- | --- |
| `game.chatLogs` | Os logs de chat que o próprio jogo grava no PC para o jogador, só dos canais que a pessoa escolheu. É leitura de arquivo. |
| `game.gameLogs` | O log que o próprio jogo grava no PC (avisos de combate, de coleta e afins). É leitura de arquivo. |
| `clipboard.onShortcut` | A área de transferência, só no momento em que a pessoa aperta o atalho do addon. Nunca sozinho. |
| `game.windows` | A lista das janelas do jogo e as miniaturas delas; traz para a frente a que a pessoa escolher. |
| `shortcuts` | Os atalhos de teclado do addon: o host lê a tecla e avisa o addon. Nunca manda tecla a outro programa. |
| `game.files` | Os arquivos que o jogo grava no PC, só nas pastas `read` de `folders` e só os nomes que casam. É leitura de arquivo. |
| `game.addonFiles` | Grava os arquivos do próprio addon nas pastas `write` de `folders` (como um addon do jogo em `Interface/AddOns`). Não grava fora delas nem mexe nos arquivos do jogo. |
| `overlay` | Os painéis na janela transparente por cima do jogo. Obrigatória para quem tem `panels`. |

**Nenhuma delas toca no cliente do jogo.** Nenhum addon lê a memória do jogo, injeta código nele, manda tecla ou
clique a ele, recorta ou amplia a tela dele, ou automatiza qualquer ação dentro dele. O que se lê são arquivos que o
jogo grava para o jogador, o que a pessoa copia e APIs públicas.

## Pastas do jogo (`folders`)

Um addon pode ler os arquivos que o jogo grava no PC (o SavedVariables do WoW, um log) e instalar os arquivos dele na
pasta do jogo (um addon do próprio jogo em `Interface/AddOns`). Cada pasta é declarada aqui, e quem instala vê a lista:

```json
"permissions": ["game.files", "game.addonFiles"],
"folders": [
  { "id": "saved", "path": "{game}/WTF/Account/*/SavedVariables", "match": "^NextParty\\.lua$", "access": "read" },
  { "id": "addon", "path": "{game}/Interface/AddOns/NextParty", "match": "^NextParty\\.(toc|lua)$", "access": "write" }
]
```

| Campo | O que é |
| --- | --- |
| `id` | Único no addon, em kebab-case. É o que a página pede (`game.files.read { folder: "saved" }`). |
| `path` | Começa por `{game}` (uma pasta do jogo, veja [jogo.md](jogo.md)), `%DOCUMENTS%`, `%LOCALAPPDATA%`, `%APPDATA%` ou `%USERPROFILE%`. `*` vale um nível de pasta qualquer; `..` só aqui, declarado. |
| `match` | Expressão regular sobre o nome do arquivo: só o que casa é listado, lido ou gravado. |
| `access` | `read` (pede a permissão `game.files`) ou `write` (pede `game.addonFiles`; grava só dentro desta pasta). |

No máximo 8. O host confere tudo com o manifesto que ele mesmo leu: pasta declarada, nome que casa, caminho final
dentro da pasta, tamanho (até 4 MB por leitura, 1 MB por arquivo gravado). Os pedidos estão em
[protocolo.md](protocolo.md).

## O jogo (`jogo.json`)

O site que publica os addons de um jogo descreve o jogo num `jogo.json` ao lado das pastas dos addons. É por ele que
quem hospeda acha a janela do jogo e lista os addons, sem versão nova para um jogo ou addon novo. Formato em
[jogo.md](jogo.md).

## Conferir um manifesto

```ts
import { validateManifest } from "@overlay/kit";

const result = validateManifest(JSON.parse(texto));
if (!result.ok) console.error(result.errors); // ex.: 'permissions: quem tem painéis precisa pedir "overlay"'
```
