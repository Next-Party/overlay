import { dragTo, type InstalledPanel, type PanelLayout, panelSandbox, placePanel, resizeSide, resizeTo } from "@overlay/kit";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef } from "react";
import type { Height } from "./tipos.ts";
import { GearIcon } from "./icons.tsx";
import type { PanelRouter } from "./panel-router.ts";

/** Antes de o painel dizer a altura dele. */
const START_HEIGHT = 48;

/**
 * A moldura de um painel: barra de título, o iframe isolado e, no editor, a capa que deixa arrastar e a alça de
 * tamanho. Na prévia do cartão de opções é uma cópia parada, no tamanho e na opacidade escolhidos.
 */
export function PanelFrame({
  panel,
  frameKey,
  layout,
  height,
  editing,
  hidden = false,
  preview = false,
  router,
  onChange,
  onSettings,
  onKeyDown,
  onHover,
}: {
  panel: InstalledPanel;
  /** A chave no roteador: a do painel ou a da cópia da prévia. */
  frameKey: string;
  layout: PanelLayout;
  height: Height | undefined;
  editing: boolean;
  hidden?: boolean;
  preview?: boolean;
  router: PanelRouter;
  onChange?: (next: Partial<PanelLayout>) => void;
  onSettings?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Fora do editor: o mouse entrou (true) ou saiu (false) deste painel. */
  onHover?: (over: boolean) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { url } = panel;

  useEffect(() => {
    const target = frame.current?.contentWindow ?? null;
    if (!target) return;
    router.register(frameKey, target, url);
    return () => router.unregister(frameKey, target);
  }, [frameKey, url, router]);

  const movable = editing && !preview && !layout.locked && onChange !== undefined;
  const background = `color-mix(in srgb, var(--overlay-panel-bg) ${layout.opacity}%, transparent)`;
  const style: CSSProperties = preview
    ? ({ width: panel.panel.width, backgroundColor: background, zoom: layout.scale / 100 } as CSSProperties)
    : {
        ...placePanel(layout, layout.scale / 100),
        width: panel.panel.width,
        backgroundColor: background,
        // Escondido com `visibility`, nunca `display: none`: o quadro sem layout não mede o conteúdo, e o painel vazio
        // que abre (o mercado pelo atalho) nunca diria que cresceu.
        ...(hidden ? { visibility: "hidden" as const, pointerEvents: "none" as const } : {}),
      };

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!movable || !onChange || event.button !== 0) return;
    const element = event.currentTarget;
    const size = element.getBoundingClientRect();
    const area = { width: window.innerWidth, height: window.innerHeight };
    const from = { x: event.clientX, y: event.clientY };
    const side = (event.target as HTMLElement).dataset.resize as "left" | "right" | undefined;
    const start = { x: layout.x, y: layout.y, scale: layout.scale };
    element.setPointerCapture(event.pointerId);
    element.onpointermove = (move) => {
      const dx = move.clientX - from.x;
      if (side) onChange({ scale: resizeTo(start, dx, size.width, side) });
      else onChange(dragTo(start, { dx, dy: move.clientY - from.y }, area, size));
    };
    element.onlostpointercapture = () => {
      element.onpointermove = null;
    };
  }

  const empty = height?.empty === true;
  return (
    <section
      aria-label={`${panel.addonName}: ${panel.panel.name}`}
      data-painel={preview ? undefined : frameKey}
      tabIndex={editing && !preview ? 0 : undefined}
      onPointerDown={onPointerDown}
      onPointerEnter={editing || preview ? undefined : () => onHover?.(true)}
      // O painel que aparece debaixo do mouse parado não recebe "enter": o primeiro movimento avisa.
      onPointerMove={editing || preview ? undefined : () => onHover?.(true)}
      onPointerLeave={editing || preview ? undefined : () => onHover?.(false)}
      onKeyDown={onKeyDown}
      style={style}
      className={["painel", preview && "previa", editing && !preview && "editando", movable && "livre"].filter(Boolean).join(" ")}
    >
      <header className="titulo">
        <span>{panel.panel.name}</span>
        {onSettings ? (
          <button
            type="button"
            className="icone"
            aria-label={`Opções de ${panel.panel.name}`}
            title={`Opções de ${panel.panel.name}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onSettings}
          >
            <GearIcon />
          </button>
        ) : null}
      </header>
      <div className="corpo">
        {empty && editing ? <p className="vazio">Nada para mostrar agora.</p> : null}
        <iframe
          ref={frame}
          title={`${panel.addonName}: ${panel.panel.name}`}
          src={url}
          sandbox={panelSandbox(url, window.location.origin)}
          referrerPolicy="no-referrer"
          allow=""
          style={{ height: empty ? 0 : (height?.height ?? START_HEIGHT) }}
        />
        {editing ? <div className="capa" /> : null}
      </div>
      {movable ? <span data-resize={resizeSide(layout.x)} className={`alca ${resizeSide(layout.x) === "left" ? "esquerda" : "direita"}`} /> : null}
    </section>
  );
}
