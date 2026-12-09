import { panelMessageOrigin, panelSandbox, parseThemeCss, type ThemeVariables, validateManifest } from "@overlay/kit";
import { connectPage, createHost, installedPanels, type PageLink, windowTransport } from "@overlay/kit/host";
import eveCss from "../../../../temas/eve/tema.css?raw";
import padraoCss from "../../../../temas/padrao/tema.css?raw";
import poe2Css from "../../../../temas/poe2/tema.css?raw";
import "../../../../temas/padrao/tema.css";
import manifestJson from "../../demo/manifesto.json";
import "./harness.css";

/**
 * Um host de mentira, para ver o motor no navegador: faz o papel do programa que hospeda (o NextParty, por exemplo).
 * Os painéis vêm de outra origem ("localhost" se esta página está em "127.0.0.1"), como no uso real.
 */
const params = new URLSearchParams(location.search);
// Fora desta máquina (a demo publicada no GitHub Pages) só há uma origem: os painéis rodam nela, com origem opaca.
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const sameOrigin = !local || params.has("mesma-origem");
const addonOrigin = sameOrigin ? location.origin : `${location.protocol}//${location.hostname === "localhost" ? "127.0.0.1" : "localhost"}:${location.port}`;
// Relativo à pasta desta página, para valer também num subcaminho (next-party.github.io/overlay/).
const manifestUrl = new URL(`demo/manifesto.json`, `${addonOrigin}${new URL("./", location.href).pathname}`).href;

const checked = validateManifest(manifestJson);
if (!checked.ok) throw new Error(`manifesto de exemplo inválido: ${checked.errors.join("; ")}`);
const manifest = checked.value;

const themes: Record<string, ThemeVariables> = {};
for (const [id, css] of Object.entries({ padrao: padraoCss, eve: eveCss, poe2: poe2Css })) {
  const parsed = parseThemeCss(css);
  if (parsed.ok) themes[id] = parsed.value;
}
let themeId = manifest.theme ?? "padrao";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const engine = $<HTMLIFrameElement>("motor");
engine.src = `./index.html?host=${encodeURIComponent(location.origin)}`;
const log = $<HTMLOListElement>("registro");
function note(text: string): void {
  const item = document.createElement("li");
  item.textContent = `${new Date().toLocaleTimeString("pt-BR")} ${text}`;
  log.prepend(item);
  while (log.children.length > 6) log.lastElementChild?.remove();
}

let mode = { editing: false, hidden: false };
const host = createHost({
  transport: windowTransport(engine.contentWindow!, location.origin),
  panels: installedPanels(manifest, manifestUrl),
  theme: themes[themeId] ?? {},
  shortcuts: { edit: "F8", hide: "F9" },
  onData: ({ from, data }) => note(`dado de ${from}: ${JSON.stringify(data)}`),
  onRequest: ({ name, from }) => {
    note(`pedido "${name}" de ${from}`);
    if (name === "hora") return new Date().toLocaleTimeString("pt-BR");
    throw new Error(`o host não conhece "${name}"`);
  },
  onLeave: () => {
    mode = { ...mode, editing: false };
    paint();
    note("saiu do editor");
  },
  // O botão do editor sobre o jogo: como o app, abre o editor.
  onEdit: () => setMode({ editing: true }),
});

function setMode(next: Partial<typeof mode>): void {
  mode = { ...mode, ...next };
  host.setMode(mode);
  paint();
  // Como o app faria: com o editor aberto, o foco vai para a janela do motor (as setas e o Esc chegam lá).
  if (mode.editing) engine.focus();
}

function paint(): void {
  $("editar").setAttribute("aria-pressed", String(mode.editing));
  $("esconder").setAttribute("aria-pressed", String(mode.hidden));
}

// A página de fundo: um iframe escondido, aberto enquanto o addon está instalado.
function openBackground(): void {
  if (!manifest.background) return;
  const url = new URL(manifest.background, manifestUrl).href;
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.title = "Página de fundo do addon";
  frame.sandbox.value = panelSandbox(url, location.origin);
  frame.src = url;
  document.body.append(frame);
  host.attachPage(connectPage({ target: frame.contentWindow!, url, addon: manifest.id, role: "background", permissions: manifest.permissions, theme: themes[themeId] ?? {}, messageOrigin: panelMessageOrigin(url, location.origin) }));
}

let addonWindow: PageLink | null = null;
function openInterface(): void {
  const url = new URL(manifest.interface, manifestUrl).href;
  const opened = window.open(url, "addon-demo", "width=480,height=360");
  if (!opened) return;
  addonWindow?.close();
  addonWindow = connectPage({ target: opened, url, addon: manifest.id, role: "interface", permissions: manifest.permissions, theme: themes[themeId] ?? {} });
  host.attachPage(addonWindow);
}

const select = $<HTMLSelectElement>("tema");
for (const id of Object.keys(themes)) select.append(new Option(id, id, id === themeId, id === themeId));
select.onchange = () => {
  themeId = select.value;
  host.setTheme(themes[themeId] ?? {});
};
$<HTMLInputElement>("mesma").checked = sameOrigin;
$<HTMLInputElement>("mesma").disabled = !local;
$<HTMLInputElement>("mesma").onchange = (event) => {
  const url = new URL(location.href);
  if ((event.target as HTMLInputElement).checked) url.searchParams.set("mesma-origem", "1");
  else url.searchParams.delete("mesma-origem");
  location.href = url.href;
};
$("editar").onclick = () => setMode({ editing: !mode.editing });
$("esconder").onclick = () => setMode({ hidden: !mode.hidden });
$("nota").onclick = () => host.sendData(`${manifest.id}/notas`, `nota do host às ${new Date().toLocaleTimeString("pt-BR")}`);
$("interface").onclick = openInterface;
window.addEventListener("keydown", (event) => {
  if (event.key === "F8") setMode({ editing: !mode.editing });
  if (event.key === "F9") setMode({ hidden: !mode.hidden });
});
paint();
openBackground();
note(`painéis em ${addonOrigin}`);
