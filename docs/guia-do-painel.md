# Guia: pôr o seu addon sobre o jogo

Este guia é para quem escreve um addon e quer que ele apareça no overlay, por cima do jogo. Ele diz o que o addon
precisa entregar, o que acontece quando falta alguma parte e como testar antes de abrir o PR. O formato completo do
manifesto está em [manifesto.md](manifesto.md) e as mensagens em [protocolo.md](protocolo.md).

> **Verifique o seu addon:** em [overlay.nextpartyapp.com/verificar.html](https://overlay.nextpartyapp.com/verificar.html),
> cole o endereço do manifesto e veja esta lista de conferência marcada, painel por painel, com a prévia de verdade e as
> opções para mexer. Dá também para colar o manifesto, ou abrir `verificar.html` no `npm run dev`.

## O que a pessoa vê

Antes do código, o resultado. Com o seu addon instalado:

1. **O card sobre o jogo.** O motor põe o seu painel num card com a barra de título. Passando o mouse, dá para
   arrastar pela barra, recolher até a barra, travar (travado, o card não anda e o clique vai para o jogo) e fechar no
   X. O X tira o card da tela (volta pelo editor); num painel que abre pelo atalho e registra `onClose`, o X fecha o
   painel do jeito do addon e o atalho abre de novo.
2. **O editor** (pelo atalho ou pelo botão no topo da tela). Com o mouse em cima do card, a borda acende e aparecem
   três botões: travar, opções e tirar da tela. À direita ficam os controles: cada card é um botão de ligar e desligar,
   tamanho e opacidade de todos e encaixar na grade. Os controles mudam de lugar arrastando pelo título; o duplo clique
   no título os devolve para a direita.
3. **O cartão de opções** (a engrenagem do card). À esquerda, as opções que o **seu addon** declarou e as do card
   (mostrar, travar, recolher, opacidade). À direita, a **prévia**: uma cópia do seu painel com dados de exemplo, que
   muda junto com cada opção.

Mover, travar, recolher, tamanho e opacidade são do motor: o seu painel não precisa (e não deve) fazer nada disso.

## Lista de conferência

| O que | Obrigatório | Sem isso |
| --- | --- | --- |
| Manifesto válido (`validateManifest` do kit) | sim | O addon não é instalado. Nada aparece. |
| `"overlay"` em `permissions` | sim, para ter painel | O manifesto é recusado (`quem tem painéis precisa pedir "overlay"`). |
| A página própria do addon (`interface`) | sim | O manifesto é recusado. É onde ficam a configuração grande, o histórico e o que não cabe sobre o jogo. |
| Cada painel em `panels`, com `id`, `name`, `url`, `width` e `position` | sim | Sem painel na lista, o addon não aparece no overlay (só na página dele). |
| A página do painel abre por `https://` (ou `http://localhost` para desenvolver) | sim | O motor descarta o painel. |
| A página do painel chama `connectPanel()` do kit | sim | O card fica parado em 48 px, sem tema, sem altura certa e sem receber nada. |
| O painel desenha algo (altura maior que zero) | quando há o que mostrar | Altura 0 é "vazio": fora do editor o card some; no editor aparece "Nada para mostrar agora". Isso é o certo quando não há dado: o card volta sozinho quando o conteúdo aparece. |
| A **prévia**: com `state.preview`, mostrar um exemplo | recomendado | A prévia do cartão de opções fica em "Nada para mostrar agora", e a pessoa não vê como o card vai ficar. |
| As **opções** do painel (`settings` no manifesto) | não | O cartão mostra só as opções do card. Use quando o painel tem jeitos diferentes de aparecer (quantas linhas, o que mostrar). |
| Fundo transparente | sim | O motor pinta o fundo do card com a opacidade que a pessoa escolhe. Se o painel pintar o próprio fundo, a opacidade não funciona. |
| As cores pelas variáveis do tema (`var(--overlay-…)`) | sim | O painel fica com outra cara quando a pessoa troca o tema. |
| Pedir ao host só o que o manifesto declara | sim | O host recusa o pedido e anota no log. |
| A página de fundo (`background`) | não | Sem ela, nada roda com o card escondido. Use para vigiar algo (um log, uma rota) e mandar o resultado ao painel. |

## Passo a passo

### 1. O manifesto

```json
{
  "id": "meu-addon",
  "name": "Meu addon",
  "game": "eve-online",
  "description": "O que ele faz, numa frase.",
  "version": "1.0.0",
  "interface": "interface.html",
  "panels": [
    {
      "id": "resumo",
      "name": "Resumo",
      "url": "resumo.html",
      "width": 280,
      "position": { "x": 0.02, "y": 0.2 },
      "settings": [
        { "id": "linhas", "label": "Linhas na tela", "type": "range", "default": 5, "min": 1, "max": 10 }
      ]
    }
  ],
  "permissions": ["overlay"]
}
```

`position` é fração da tela (0 = esquerda/em cima, 1 = direita/embaixo): vale em qualquer resolução. A altura não vai
no manifesto: é a do conteúdo.

### 2. A página do painel

```html
<!doctype html>
<html lang="pt-BR">
  <body>
    <div id="app"></div>
    <script type="module" src="./resumo.ts"></script>
  </body>
</html>
```

```ts
import { connectPanel } from "@overlay/kit/painel";

const panel = connectPanel();
const app = document.getElementById("app")!;

/** O exemplo da prévia: dados inventados, só para mostrar como o card fica. */
const EXEMPLO = ["Jita: 3 naves", "Amarr: limpo"];

let dados: string[] = [];

function render(): void {
  const state = panel.state;
  const linhas = Number(state?.options?.linhas ?? 5);
  const itens = state?.preview ? EXEMPLO : dados;
  // Sem nada para mostrar, a página fica vazia (altura 0): o motor esconde o card até ter de novo.
  app.replaceChildren(...itens.slice(0, linhas).map((texto) => Object.assign(document.createElement("p"), { textContent: texto })));
}

panel.onState(render);
panel.onData((data) => {
  dados = data as string[];
  render();
});
render();
```

O que o kit faz sozinho:

- informa a altura a cada mudança (o card cresce e encolhe com o conteúdo);
- aplica as cores do tema no `<html>`;
- num clique num campo de texto, pede o teclado ao host e devolve quando a pessoa sai do campo (a janela do overlay não
  pega o teclado sozinha, para o jogo não minimizar).

### 3. A prévia

O cartão de opções abre uma **segunda cópia** do seu painel, com `state.preview = true`. Essa cópia não recebe dados de
verdade nem pode pedir nada ao host: mostre um exemplo fixo. Sem exemplo, a prévia fica vazia.

### 4. As opções do painel

Declare em `settings` e leia em `state.options`. Os tipos são `toggle` (liga e desliga), `choice` (de 2 a 8
escolhas), `range` (número entre `min` e `max`), `multi` (várias escolhas, como as colunas de uma tabela) e `color`.
Painel com muita opção as divide em abas (`tab`) e seções (`section`); a opção que só vale com outra ligada usa
`showIf`. O motor mostra cada uma com o controle certo, guarda a escolha e manda o valor ao painel já com o padrão.
Detalhes em [manifesto.md](manifesto.md#opções-do-painel-settings).

Se o que o painel mostra muda de largura com as opções (colunas que a pessoa liga e desliga), conecte com
`connectPanel({ autoWidth: true })`: o painel abre exatamente na largura que o conteúdo pede, sem quebrar linha e sem
sobra, nunca mais estreito que a barra de título (o nome e os botões inteiros) nem mais largo que 60% da tela, até a
pessoa escolher outra pela borda (dois cliques na borda voltam à automática). A `width` do manifesto vale só antes da
primeira medida. Use largura fixa (px, `ch`) nas colunas: largura em % não tem um "tamanho do conteúdo".

Uma opção "Linhas" diz **quantas aparecem de uma vez**, não quantas existem: desenhe todas e chame
`showRows(caixa, linhas)` (de `@overlay/kit/painel`) depois de cada desenho. O kit limita a altura da caixa às primeiras
linhas e o resto rola por dentro do painel, com barra fina nas cores do tema e um degradê na borda onde ainda há
linhas escondidas. Use `maxLabel` ("Todas") no máximo e passe 0 para não limitar. Deixe o cabeçalho de uma tabela fora
da caixa que rola (o exemplo "Ameaças" da demo usa duas tabelas com as mesmas colunas fixas).

Opção é sobre **o que o card mostra e como**: colunas, quantas linhas, ordem, filtro, cores. Mostrar, travar, recolher,
tamanho, fundo e opacidade já são do motor: não repita. Regra de negócio, contas e listas longas vão para a página
própria do addon.

### 5. Quando o painel precisa do teclado inteiro

Campos de texto já funcionam (o kit cuida). Se o painel inteiro vira uma ferramenta enquanto está aberto (uma busca
aberta por um atalho, por exemplo), peça o mouse e o teclado e devolva ao fechar:

```ts
await panel.request("overlay.interact", { on: true });
// … ao fechar:
await panel.request("overlay.interact", { on: false });
```

## Como testar

```sh
npm ci
npm run dev        # http://127.0.0.1:5173/dev.html
```

1. Ponha o seu manifesto e as páginas em [`apps/engine/demo`](../apps/engine/demo) (ou copie um dos painéis de lá).
2. Abra `dev.html`: o card aparece sobre o fundo de teste. Passe o mouse, arraste pela barra, recolha e trave.
3. F8 abre o editor. Passe o mouse no card e clique na engrenagem: confira as opções e a prévia.
4. `npm run validar` confere os manifestos de `apps/` (no repositório do seu addon, chame `validateManifest` do kit na
   CI, como faz o [eve-addons](https://github.com/Next-Party/eve-addons)).

## Sintoma e causa

| Sintoma | Causa provável |
| --- | --- |
| O addon não aparece nos controles do editor | Falta `"overlay"` em `permissions`, a lista `panels` está vazia ou o manifesto não passa no `validateManifest`. |
| O card aparece com 48 px e nada dentro | A página do painel não chamou `connectPanel()` ou deu erro ao carregar (veja o console do painel). |
| O card some fora do editor | O painel está vazio (altura 0). É o comportamento certo; desenhe algo quando houver dado. |
| A prévia do cartão de opções está vazia | O painel não trata `state.preview`: mostre um exemplo. |
| A opacidade não muda nada | O painel pinta o próprio fundo. Deixe o fundo transparente. |
| Digitar num campo do card manda as teclas ao jogo | O painel não usa o kit, ou usa uma versão antiga dele. |
| Uma opção não aparece no cartão | O `settings` está fora do painel certo ou com erro (veja o `validateManifest`). |
