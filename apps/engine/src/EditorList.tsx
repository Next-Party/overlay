import type { PointerEvent } from "react";
import { type InstalledPanel, LAYOUT_LIMITS, type Layout, type PanelLayout, type Shortcuts } from "@overlay/kit";
import { Range, Switch } from "./controls.tsx";
import { CloseIcon } from "./icons.tsx";
import type { Preferences } from "./preferencias.ts";

/**
 * Os controles do editor, à direita da tela: cada painel é um botão que liga e desliga, os ajustes que valem para todos
 * (opacidade e tamanho), encaixar na grade e o botão sobre o jogo. As opções de um painel ficam na engrenagem que
 * aparece em cima dele. "Concluir" (ou Esc) devolve o jogo. Arrastar pelo título muda o lugar (fica guardado neste PC);
 * duplo clique no título volta para a direita.
 */
export function EditorList({
  panels,
  layout,
  shortcuts,
  prefs,
  onPrefs,
  onChange,
  onSettings,
  onDone,
}: {
  panels: InstalledPanel[];
  layout: Layout;
  shortcuts: Shortcuts;
  prefs: Preferences;
  onPrefs: (next: Partial<Preferences>) => void;
  onChange: (key: string, next: Partial<PanelLayout>) => void;
  onSettings: (key: string) => void;
  onDone: () => void;
}) {
  const shown = panels.filter((panel) => layout[panel.key]?.visible);
  // O valor que os controles de "todos" mostram: o do primeiro painel à mostra (todos ficam iguais ao mexer).
  const first = shown[0] ? layout[shown[0].key] : undefined;
  const all = (next: Partial<PanelLayout>) => {
    for (const panel of shown) onChange(panel.key, next);
  };

  function onGrab(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    const handle = event.currentTarget;
    const box = handle.closest("aside")?.getBoundingClientRect();
    if (!box) return;
    event.preventDefault();
    const from = { x: event.clientX, y: event.clientY };
    handle.setPointerCapture(event.pointerId);
    handle.onpointermove = (move) => {
      // O canto de cima à esquerda, preso dentro da tela; guardado como fração do espaço que sobra.
      const freeX = Math.max(1, window.innerWidth - box.width);
      const freeY = Math.max(1, window.innerHeight - box.height);
      const x = Math.min(freeX, Math.max(0, box.left + move.clientX - from.x));
      const y = Math.min(freeY, Math.max(0, box.top + move.clientY - from.y));
      onPrefs({ listAt: { x: x / freeX, y: y / freeY } });
    };
    const end = () => {
      handle.onpointermove = null;
      handle.onpointerup = null;
      handle.onlostpointercapture = null;
    };
    handle.onpointerup = end;
    handle.onlostpointercapture = end;
  }

  const at = prefs.listAt;
  const place = at
    ? { left: `calc(${at.x} * (100vw - 320px))`, top: `calc(${at.y} * (100vh - var(--lista-altura, 0px)))`, right: "auto", bottom: "auto" }
    : undefined;

  return (
    <aside
      className="lista"
      aria-label="Controles da sobreposição"
      style={place}
      ref={(element) => element?.style.setProperty("--lista-altura", `${element.offsetHeight}px`)}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="lista-topo" title="Arraste para mudar de lugar; duplo clique volta para a direita" onPointerDown={onGrab} onDoubleClick={() => onPrefs({ listAt: null })}>
        <h1>Controles da sobreposição</h1>
        <button type="button" className="icone" aria-label="Concluir" title="Concluir (Esc)" onClick={onDone}>
          <CloseIcon />
        </button>
      </header>

      <section className="grupo">
        <h2>Painéis</h2>
        {panels.length === 0 ? <p className="dica">Nenhum addon instalado pôs painel aqui.</p> : null}
        <div className="fichas">
          {panels.map((panel) => {
            const place = layout[panel.key];
            if (!place) return null;
            return (
              <button
                key={panel.key}
                type="button"
                className="ficha"
                aria-pressed={place.visible}
                title={`${panel.panel.name} · ${panel.addonName}. Clique para ${place.visible ? "tirar da tela" : "mostrar"}; duplo clique abre as opções.`}
                onClick={() => onChange(panel.key, { visible: !place.visible })}
                onDoubleClick={() => {
                  onChange(panel.key, { visible: true });
                  onSettings(panel.key);
                }}
              >
                {panel.panel.name}
              </button>
            );
          })}
        </div>
      </section>

      {first ? (
        <section className="grupo">
          <h2>Todos os painéis</h2>
          <Range label="Tamanho" value={first.scale} min={LAYOUT_LIMITS.scale[0]} max={LAYOUT_LIMITS.scale[1]} onChange={(scale) => all({ scale })} />
          <Range label="Opacidade" value={first.opacity} min={LAYOUT_LIMITS.opacity[0]} max={LAYOUT_LIMITS.opacity[1]} onChange={(opacity) => all({ opacity })} />
          <div className="opcao">
            <span>Encaixar na grade</span>
            <Switch label="Encaixar na grade" checked={prefs.snap} onChange={(snap) => onPrefs({ snap })} />
          </div>
          <div className="opcao">
            <span>Botão sobre o jogo</span>
            <Switch label="Botão sobre o jogo" checked={prefs.button} onChange={(button) => onPrefs({ button })} />
          </div>
        </section>
      ) : null}

      <p className="atalhos">
        Arraste para mover; com o mouse em cima de um painel, use o cadeado, a engrenagem e a lixeira. Setas ajustam o
        painel em foco; <kbd>Esc</kbd> sai.
        {shortcuts.edit ? (
          <>
            {" "}
            Editor: <kbd>{shortcuts.edit}</kbd>.
          </>
        ) : null}
        {shortcuts.hide ? (
          <>
            {" "}
            Esconder tudo: <kbd>{shortcuts.hide}</kbd>.
          </>
        ) : null}
      </p>
      <div className="botoes">
        <button type="button" className="botao principal" onClick={onDone}>
          Concluir
        </button>
      </div>
    </aside>
  );
}
