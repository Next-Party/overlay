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
  // A largura e a altura máxima escolhidas (sem elas, a do manifesto e a do conteúdo). Passou da altura, rola por dentro.
  const width = layout.width ?? panel.panel.width;
  const empty = height?.empty === true;
  const content = height?.height ?? START_HEIGHT;
  const frameHeight = empty ? 0 : layout.height === undefined ? content : Math.min(content, layout.height);
  const background = `color-mix(in srgb, var(--overlay-panel-bg) ${layout.opacity}%, transparent)`;
  const style: CSSProperties = preview
    ? ({ width, backgroundColor: background, zoom: layout.scale / 100 } as CSSProperties)
    : {
        ...placePanel(layout, layout.scale / 100),
        width,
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
    const target = event.target as HTMLElement;
    const side = target.dataset.resize as "left" | "right" | undefined;
    // As bordas mudam a largura ("w") ou a altura máxima ("h"); a alça do canto, o tamanho (escala).
    const edge = target.dataset.size as "w" | "h" | undefined;
    const start = { x: layout.x, y: layout.y, scale: layout.scale };
    const zoom = layout.scale / 100;
    const startWidth = width;
    const startHeight = layout.height ?? content;
    const growsRight = resizeSide(layout.x) === "right";
    element.setPointerCapture(event.pointerId);
    element.onpointermove = (move) => {
      const dx = move.clientX - from.x;
      const dy = move.clientY - from.y;
      // O painel cresce a partir do ponto em que está preso: só a parte do lado da borda anda com o mouse.
      if (edge === "w") onChange({ width: startWidth + (growsRight ? dx : -dx) / zoom / Math.max(0.5, growsRight ? 1 - layout.x : layout.x) });
      else if (edge === "h") onChange({ height: startHeight + dy / zoom / Math.max(0.5, 1 - layout.y) });
      else if (side) onChange({ scale: resizeTo(start, dx, size.width, side) });
      else onChange(dragTo(start, { dx, dy }, area, size));
    };
    element.onlostpointercapture = () => {
      element.onpointermove = null;
    };
  }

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
        {empty && (editing || preview) ? <p className="vazio">Nada para mostrar agora.</p> : null}
        <iframe
          ref={frame}
          title={`${panel.addonName}: ${panel.panel.name}`}
          src={url}
          sandbox={panelSandbox(url, window.location.origin)}
          referrerPolicy="no-referrer"
          allow=""
          style={{ height: frameHeight }}
        />
        {editing ? <div className="capa" /> : null}
      </div>
      {movable ? (
        <>
          <span data-resize={resizeSide(layout.x)} className={`alca ${resizeSide(layout.x) === "left" ? "esquerda" : "direita"}`} title="Tamanho" />
          <span data-size="w" className={`borda largura ${resizeSide(layout.x) === "left" ? "esquerda" : "direita"}`} title="Largura" />
          <span data-size="h" className="borda altura" title="Altura" />
        </>
      ) : null}
    </section>
  );
}
