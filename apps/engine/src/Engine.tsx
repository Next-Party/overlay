import {
  applyThemeVariables,
  changePanel,
  type InstalledPanel,
  isPanelUrl,
  type Layout,
  nudge,
  panelOptions,
  type PanelLayout,
  type PanelState,
  readLayout,
  type Shortcuts,
  type ThemeVariables,
} from "@overlay/kit";
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorList } from "./EditorList.tsx";
import { GearIcon } from "./icons.tsx";
import type { HostLink } from "./host-link.ts";
import { PanelFrame } from "./PanelFrame.tsx";
import { PanelRouter } from "./panel-router.ts";
import { SettingsDock } from "./SettingsCard.tsx";
import { type Height, PREVIEW } from "./tipos.ts";
import { type Preferences, readPreferences, savePreferences } from "./preferencias.ts";

const READY_EVERY_MS = 500;

/** A chave do botão do editor na conta do mouse sobre os painéis. */
const EDIT_BUTTON = "#editar";

/**
 * O motor: a página transparente sobre o jogo. Põe cada painel instalado num iframe isolado, no lugar guardado, e,
 * com o editor aberto (o atalho é do host), deixa arrastar, mudar o tamanho e a opacidade, travar e esconder.
 */
export function Engine({ host, origin = window.location.origin }: { host: HostLink; origin?: string }) {
  const router = useMemo(() => new PanelRouter(origin), [origin]);
  const [configured, setConfigured] = useState(false);
  const [panels, setPanels] = useState<InstalledPanel[]>([]);
  const [layout, setLayout] = useState<Layout>({});
  const [mode, setMode] = useState({ editing: false, hidden: false });
  const [shortcuts, setShortcuts] = useState<Shortcuts>({});
  const [heights, setHeights] = useState<Record<string, Height>>({});
  // Com tudo escondido, os painéis que estavam vazios e abriram depois (o atalho do addon): esses aparecem.
  const [raised, setRaised] = useState<ReadonlySet<string>>(new Set());
  const hiddenNow = useRef(false);
  /** Os painéis com o mouse e o teclado pedidos (`overlay.interact`): esconder tudo não os derruba abertos e invisíveis. */
  const interacting = useRef(new Set<string>());
  const emptyNow = useRef<Record<string, boolean>>({});
  /** Os painéis que sabem fechar (`closable`): o X no cabeçalho do card. */
  const [closable, setClosable] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(readPreferences);
  const changePrefs = useCallback((next: Partial<Preferences>) => {
    setPrefs((current) => {
      const updated = { ...current, ...next };
      savePreferences(updated);
      return updated;
    });
  }, []);
  const theme = useRef<ThemeVariables>({});
  const applied = useRef<string[]>([]);
  const editing = mode.editing;

  // O que cada painel precisa saber, sempre o mais novo, para o `init` de quem acabou de carregar.
  const latest = useRef({ panels, layout, editing });
  useEffect(() => {
    latest.current = { panels, layout, editing };
  });

  const stateOf = useCallback((key: string, current = latest.current): PanelState => {
    const preview = key.endsWith(PREVIEW);
    const base = preview ? key.slice(0, -PREVIEW.length) : key;
    const panel = current.layout[base];
    const settings = current.panels.find((item) => item.key === base)?.panel.settings;
    const options = panelOptions(settings, panel?.options);
    return { editing: current.editing, visible: panel?.visible ?? true, scale: panel?.scale ?? 100, opacity: panel?.opacity ?? 80, preview, ...(settings?.length ? { options } : {}) };
  }, []);

  const setTheme = useCallback(
    (next: ThemeVariables) => {
      theme.current = next;
      applied.current = applyThemeVariables(document.documentElement, next, applied.current);
      for (const panel of latest.current.panels) for (const key of [panel.key, panel.key + PREVIEW]) router.post(key, { type: "theme", theme: next });
    },
    [router],
  );

  // O host: configuração, tema, modo e dados para os painéis.
  useEffect(() => {
    const stop = host.listen((message) => {
      switch (message.type) {
        case "configure": {
          // O motor confere de novo: só http(s) e só addon que pediu "overlay".
          const usable = message.panels.filter((panel) => isPanelUrl(panel.url) && panel.permissions.includes("overlay"));
          setPanels(usable);
          setLayout(readLayout(message.layout, Object.fromEntries(usable.map((panel) => [panel.key, panel.panel.position]))));
          setShortcuts(message.shortcuts ?? {});
          setTheme(message.theme);
          setConfigured(true);
          return;
        }
        case "theme":
          setTheme(message.theme);
          return;
        case "mode":
          setMode({ editing: message.editing, hidden: message.hidden });
          // Esconder de novo esconde também o que tinha aberto.
          if (message.hidden && !hiddenNow.current) setRaised(new Set(interacting.current));
          hiddenNow.current = message.hidden;
          if (!message.editing) setSelected(null);
          return;
        case "data":
          router.post(message.panel, message.from === undefined ? { type: "data", data: message.data } : { type: "data", data: message.data, from: message.from });
          return;
        case "reply":
          router.post(message.panel, { type: "reply", id: message.id, ok: message.ok, data: message.data, ...(message.error === undefined ? {} : { error: message.error }) });
      }
    });
    return stop;
  }, [host, router, setTheme]);

  // O "ready" se repete até o host configurar: ele pode ainda não estar ouvindo quando o motor carrega.
  useEffect(() => {
    if (configured) return;
    host.send({ type: "ready" });
    const timer = setInterval(() => host.send({ type: "ready" }), READY_EVERY_MS);
    return () => clearInterval(timer);
  }, [configured, host]);

  // Os painéis.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const found = router.handle(event);
      if (!found) return;
      const { key, message } = found;
      const preview = key.endsWith(PREVIEW);
      const panel = latest.current.panels.find((item) => item.key === (preview ? key.slice(0, -PREVIEW.length) : key));
      if (!panel) return;
      switch (message.type) {
        case "ready":
          router.post(key, { type: "init", addon: panel.addon, panel: panel.panel.id, role: "panel", theme: theme.current, state: stateOf(key) });
          return;
        case "height": {
          const empty = message.empty === true;
          const wasEmpty = emptyNow.current[key] === true;
          emptyNow.current[key] = empty;
          // Abriu com tudo escondido (estava vazio): aparece. Ficou vazio: volta a seguir o "esconder".
          if (!preview && hiddenNow.current && !empty && wasEmpty) setRaised((set) => new Set(set).add(key));
          if (empty) setRaised((set) => (set.has(key) ? new Set([...set].filter((item) => item !== key)) : set));
          const width = message.width === undefined ? undefined : Math.max(0, Math.min(4000, message.width));
          setHeights((current) => ({ ...current, [key]: { height: Math.max(0, Math.min(4000, message.height)), empty, ...(width === undefined ? {} : { width }) } }));
          return;
        }
        case "closable":
          if (!preview) setClosable((set) => (message.closable === set.has(key) ? set : message.closable ? new Set(set).add(key) : new Set([...set].filter((item) => item !== key))));
          return;
        case "send":
          // A cópia da prévia só mostra: não manda nada nem pede nada.
          if (!preview) host.send({ type: "data", panel: panel.key, data: message.data, ...(message.to === undefined ? {} : { to: message.to }) });
          return;
        case "request":
          if (preview) {
            router.post(key, { type: "reply", id: message.id, ok: false, error: "prévia" });
            return;
          }
          if (message.name === "overlay.interact" && typeof message.data === "object" && message.data !== null && (message.data as { on?: unknown }).on === true) {
            // Pegar o mouse com o painel invisível deixaria a tela inteira presa sem nada à mostra.
            if (latest.current.layout[key]?.visible === false) {
              router.post(key, { type: "reply", id: message.id, ok: false, error: "painel escondido" });
              return;
            }
            // Quem pede o mouse aparece, mesmo com tudo escondido.
            setRaised((set) => (set.has(key) ? set : new Set(set).add(key)));
            interacting.current.add(key);
          } else if (message.name === "overlay.interact") {
            interacting.current.delete(key);
          }
          host.send({ type: "request", panel: panel.key, addon: panel.addon, permissions: panel.permissions, id: message.id, name: message.name, data: message.data });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [host, router, stateOf]);

  // Cada mudança de modo ou de layout chega aos painéis.
  useEffect(() => {
    for (const panel of panels) for (const key of [panel.key, panel.key + PREVIEW]) router.post(key, { type: "state", state: stateOf(key, { panels, layout, editing }) });
  }, [panels, layout, editing, router, stateOf]);

  const change = useCallback(
    (key: string, next: Partial<PanelLayout>) => {
      // Do mais novo, e não do estado da renderização: num arrasto, as mudanças chegam antes de cada renderização.
      const current = latest.current.layout;
      const panel = current[key];
      if (!panel) return;
      const updated = { ...current, [key]: changePanel(panel, next) };
      latest.current = { ...latest.current, layout: updated };
      setLayout(updated);
      host.send({ type: "layout", layout: JSON.stringify(updated) });
    },
    [host],
  );

  // Os painéis com o mouse em cima, fora do editor: o host recebe o mouse só enquanto houver algum.
  const hovered = useRef(new Set<string>());
  const hover = useCallback(
    (key: string, over: boolean) => {
      const before = hovered.current.size > 0;
      if (over) hovered.current.add(key);
      else hovered.current.delete(key);
      const after = hovered.current.size > 0;
      if (before !== after) host.send({ type: "pointer", over: after });
    },
    [host],
  );

  const leave = useCallback(() => {
    setSelected(null);
    setMode((current) => ({ ...current, editing: false }));
    host.send({ type: "leave" });
  }, [host]);

  useEffect(() => {
    if (!editing) return;
    // Esc sai do editor e devolve o jogo (o host tira o foco desta janela).
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (selected) setSelected(null);
      else leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, selected, leave]);

  // No editor dentro de um iframe (a configuração do site, reduzida), Ctrl+roda vai para quem mostra: a roda não sai
  // do iframe, e sem isto o navegador aproximaria a página inteira.
  useEffect(() => {
    if (!editing || window.parent === window) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      host.send({ type: "zoom", step: event.deltaY < 0 ? 1 : -1 });
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [editing, host]);

  function onArrow(event: KeyboardEvent, key: string) {
    const panel = layout[key];
    const step = panel ? nudge(panel, event.key) : null;
    if (!step) return;
    event.preventDefault();
    change(key, step);
  }

  const shown = mode.hidden && !editing ? panels.filter((panel) => raised.has(panel.key)) : panels;
  // Painel que sumiu com o mouse em cima não avisa a saída: some da conta aqui.
  // O botão que abre o editor sobre o jogo: fora do editor, com a sobreposição à mostra e algum painel instalado.
  const editButton = configured && prefs.button && !editing && !mode.hidden && panels.length > 0;
  const visibleKeys = [
    ...panels.filter((panel) => shown.includes(panel) && layout[panel.key]?.visible !== false && heights[panel.key]?.empty !== true).map((panel) => panel.key),
    ...(editButton ? [EDIT_BUTTON] : []),
  ].join("|");
  useEffect(() => {
    const keys = new Set(visibleKeys.split("|"));
    let changed = false;
    for (const key of hovered.current) {
      if (editing || !keys.has(key)) {
        hovered.current.delete(key);
        changed = true;
      }
    }
    if (changed && hovered.current.size === 0) host.send({ type: "pointer", over: false });
  }, [visibleKeys, editing, host]);
  const selectedPanel = selected ? panels.find((panel) => panel.key === selected) : undefined;

  return (
    <div className="motor" data-editando={editing}>
      {editing ? <div className="grade" /> : null}
      {editButton ? (
        <EditButton
          at={prefs.buttonAt}
          onHover={(over) => hover(EDIT_BUTTON, over)}
          onMove={(buttonAt) => changePrefs({ buttonAt })}
          onOpen={() => {
            hover(EDIT_BUTTON, false);
            host.send({ type: "edit" });
          }}
        />
      ) : null}
      {panels.map((panel) => {
        const place = layout[panel.key];
        if (!place) return null;
        const height = heights[panel.key];
        // O iframe fica vivo escondido: o painel continua recebendo dados e volta na hora.
        const hidden = !shown.includes(panel) || !place.visible || (!editing && height?.empty === true);
        return (
          <PanelFrame
            key={panel.key}
            panel={panel}
            frameKey={panel.key}
            layout={place}
            height={height}
            editing={editing}
            hidden={hidden}
            router={router}
            snap={prefs.snap}
            onChange={(next) => change(panel.key, next)}
            onSettings={editing ? () => setSelected(panel.key) : undefined}
            onRemove={editing ? () => change(panel.key, { visible: false }) : undefined}
            // O X do cabeçalho: o painel que sabe fechar (abre pelo atalho) fecha do jeito dele; os outros saem da tela e
            // voltam pelo editor.
            onClose={() => (closable.has(panel.key) ? router.post(panel.key, { type: "close" }) : change(panel.key, { visible: false }))}
            onKeyDown={(event) => onArrow(event, panel.key)}
            onHover={hidden ? undefined : (over) => hover(panel.key, over)}
          />
        );
      })}
      {editing && selectedPanel && layout[selectedPanel.key] ? (
        <SettingsDock
          panel={selectedPanel}
          layout={layout[selectedPanel.key]!}
          height={heights[selectedPanel.key + PREVIEW]}
          router={router}
          onChange={(next) => change(selectedPanel.key, next)}
          onClose={() => setSelected(null)}
        />
      ) : null}
      {editing && !selectedPanel ? (
        <EditorList panels={panels} layout={layout} shortcuts={shortcuts} prefs={prefs} onPrefs={changePrefs} onChange={change} onSettings={setSelected} onDone={leave} />
      ) : null}
    </div>
  );
}

/** Quanto o mouse anda com o botão apertado para virar arrasto (e não clique). */
const DRAG_THRESHOLD = 4;

/**
 * O botão do editor sobre o jogo: clicar abre o editor; arrastar leva o botão para onde a pessoa quiser (o lugar fica
 * guardado neste PC, em frações da tela).
 */
function EditButton({ at, onHover, onMove, onOpen }: { at: { x: number; y: number }; onHover: (over: boolean) => void; onMove: (at: { x: number; y: number }) => void; onOpen: () => void }) {
  const dragged = useRef(false);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const element = event.currentTarget;
    const from = { x: event.clientX, y: event.clientY };
    const start = element.getBoundingClientRect();
    dragged.current = false;
    element.setPointerCapture(event.pointerId);
    element.onpointermove = (move) => {
      const dx = move.clientX - from.x;
      const dy = move.clientY - from.y;
      if (!dragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragged.current = true;
      const width = window.innerWidth;
      const height = window.innerHeight;
      // O centro do botão, preso dentro da tela.
      const x = Math.min(width - start.width / 2, Math.max(start.width / 2, start.left + start.width / 2 + dx));
      const y = Math.min(height - start.height, Math.max(0, start.top + dy));
      onMove({ x: x / width, y: y / Math.max(1, height - start.height) });
    };
    const end = () => {
      element.onpointermove = null;
      element.onpointerup = null;
      element.onlostpointercapture = null;
    };
    element.onpointerup = end;
    element.onlostpointercapture = end;
  }

  return (
    <button
      type="button"
      className="abrir-editor"
      aria-label="Editar a sobreposição"
      title="Editar a sobreposição (arraste para mudar de lugar)"
      style={{ left: `${at.x * 100}%`, top: `calc(${at.y} * (100% - 28px))` }}
      onPointerDown={onPointerDown}
      onPointerEnter={() => onHover(true)}
      onPointerMove={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      onClick={() => {
        // Soltar depois de arrastar não abre o editor.
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        onOpen();
      }}
    >
      <GearIcon />
    </button>
  );
}
