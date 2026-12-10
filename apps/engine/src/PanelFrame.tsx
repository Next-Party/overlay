import { dragTo, type InstalledPanel, type PanelLayout, panelSandbox, panelWidth, placePanel, resizeSide, resizeTo, snapTo } from "@overlay/kit";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Height } from "./tipos.ts";
import { ChevronIcon, CloseIcon, GearIcon, LockIcon, TrashIcon, UnlockIcon } from "./icons.tsx";
import type { PanelRouter } from "./panel-router.ts";

/** A borda da moldura de cada lado, em px (`.painel` no engine.css). */
const FRAME_BORDER = 1;

/** Antes de o painel dizer a altura dele. */
const START_HEIGHT = 48;

/**
 * A moldura de um painel: barra de título, o iframe isolado e as alças.
 *
 * - Sobre o jogo: arrasta pela barra de título, sem abrir o editor. A seta recolhe o painel até a barra; o cadeado
 *   trava: travado, o painel não anda e o clique atravessa até o jogo (só o cadeado responde, para destravar).
 * - No editor: arrasta pelo painel inteiro, muda o tamanho pelas alças e, com o mouse em cima, mostra a barra de
 *   ferramentas (travar, opções e tirar da tela).
 * - Na prévia do cartão de opções: uma cópia parada, no tamanho e na opacidade escolhidos.
 */
export function PanelFrame({
  panel,
  frameKey,
  layout,
  height,
  editing,
  hidden = false,
  preview = false,
  snap = false,
  router,
  onChange,
  onSettings,
  onRemove,
  onClose,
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
  /** Arrastar encaixa na grade. */
  snap?: boolean;
  router: PanelRouter;
  onChange?: (next: Partial<PanelLayout>) => void;
  onSettings?: () => void;
  /** Tira o painel da tela (volta pela lista do editor). */
  onRemove?: () => void;
  /** O X do cabeçalho, sem precisar abrir o card recolhido: fecha o painel ou o tira da tela (volta pelo editor). */
  onClose?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Fora do editor: o mouse entrou (true) ou saiu (false) de onde o painel responde. */
  onHover?: (over: boolean) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const title = useRef<HTMLElement>(null);
  const { url } = panel;
  // A barra de título inteira (o nome sem cortar e os botões): o painel na largura do conteúdo nunca fica mais estreito.
  const [titleWidth, setTitleWidth] = useState(0);

  useEffect(() => {
    const target = frame.current?.contentWindow ?? null;
    if (!target) return;
    router.register(frameKey, target, url);
    return () => router.unregister(frameKey, target);
  }, [frameKey, url, router]);

  const live = !preview && onChange !== undefined;
  const movable = live && !layout.locked;
  const playing = !editing && !preview;
  const collapsed = layout.collapsed === true && !preview;
  // A largura e a altura máxima escolhidas (sem elas, a do conteúdo, se o painel informa, ou a do manifesto, e a altura
  // do conteúdo). Passou da altura, rola por dentro.
  // A largura do conteúdo é a da página; a moldura (`.painel`, border-box) soma a borda dos dois lados.
  const natural = height?.width === undefined ? undefined : height.width + FRAME_BORDER * 2;
  const width = panelWidth(panel.panel.width, layout.width, natural, window.innerWidth, preview ? 100 : layout.scale, titleWidth);
  const empty = height?.empty === true;
  const content = height?.height ?? START_HEIGHT;
  const frameHeight = empty || collapsed ? 0 : layout.height === undefined ? content : Math.min(content, layout.height);
  const background = `color-mix(in srgb, var(--overlay-panel-bg) ${layout.opacity}%, transparent)`;
  // A opacidade do painel inteiro (conteúdo junto); a do fundo vem acima.
  const alpha = layout.alpha === undefined || layout.alpha >= 100 ? undefined : layout.alpha / 100;
  const style: CSSProperties = preview
    ? ({ width, backgroundColor: background, opacity: alpha, zoom: layout.scale / 100 } as CSSProperties)
    : {
        ...placePanel(layout, layout.scale / 100),
        width,
        backgroundColor: background,
        opacity: alpha,
        // Escondido com `visibility`, nunca `display: none`: o quadro sem layout não mede o conteúdo, e o painel vazio
        // que abre (o mercado pelo atalho) nunca diria que cresceu.
        ...(hidden ? { visibility: "hidden" as const, pointerEvents: "none" as const } : {}),
      };

  useLayoutEffect(() => {
    const header = title.current;
    if (!header) return;
    const name = header.firstElementChild as HTMLElement | null;
    const actions = header.querySelector<HTMLElement>(".acoes");
    const style = getComputedStyle(header);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const gap = actions ? parseFloat(style.columnGap) || 0 : 0;
    const next = Math.ceil((name?.scrollWidth ?? 0) + (actions?.offsetWidth ?? 0) + gap + padding + FRAME_BORDER * 2);
    setTitleWidth((current) => (current === next ? current : next));
  }, [panel.panel.name, live, editing, preview, onClose]);

  /** Arrastar (pela barra sobre o jogo, pelo painel inteiro no editor) e as alças de tamanho (só no editor). */
  function startDrag(event: PointerEvent<HTMLElement>, element: HTMLElement) {
    if (!movable || !onChange || event.button !== 0) return;
    const size = element.getBoundingClientRect();
    const area = { width: window.innerWidth, height: window.innerHeight };
    const from = { x: event.clientX, y: event.clientY };
    const target = event.target as HTMLElement;
    const side = editing ? (target.dataset.resize as "left" | "right" | undefined) : undefined;
    // As bordas mudam a largura ("w") ou a altura máxima ("h"); a alça do canto, o tamanho (escala).
    const edge = editing ? (target.dataset.size as "w" | "h" | undefined) : undefined;
    const start = { x: layout.x, y: layout.y, scale: layout.scale, growUp: layout.growUp === true };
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
      // Crescendo para cima, a borda da altura fica em cima e a base não anda: o painel cresce todo para o topo.
      else if (edge === "h") onChange({ height: layout.growUp ? startHeight - dy / zoom : startHeight + dy / zoom / Math.max(0.5, 1 - layout.y) });
      else if (side) onChange({ scale: resizeTo(start, dx, size.width, side) });
      else {
        const place = dragTo(start, { dx, dy }, area, size);
        onChange(snap ? snapTo(place, area, size) : place);
      }
    };
    const end = () => {
      element.onpointermove = null;
      element.onpointerup = null;
      element.onlostpointercapture = null;
    };
    // Soltar o botão encerra mesmo se a captura não tiver avisado a perda (alguns eventos sintéticos não avisam).
    element.onpointerup = end;
    element.onlostpointercapture = end;
  }

  // Sobre o jogo, o travado só responde no cadeado: o resto deixa o clique ir ao jogo.
  const hoverAll = playing && !layout.locked && onHover;
  const hoverHandlers = (on: boolean) =>
    on && onHover
      ? {
          onPointerEnter: () => onHover(true),
          // O painel que aparece debaixo do mouse parado não recebe "enter": o primeiro movimento avisa.
          onPointerMove: () => onHover(true),
          onPointerLeave: () => onHover(false),
        }
      : {};

  const stop = { onPointerDown: (event: PointerEvent) => event.stopPropagation() };
  const name = panel.panel.name;

  return (
    <section
      aria-label={`${panel.addonName}: ${name}`}
      data-painel={preview ? undefined : frameKey}
      tabIndex={editing && !preview ? 0 : undefined}
      onPointerDown={editing ? (event) => startDrag(event, event.currentTarget) : undefined}
      {...hoverHandlers(Boolean(hoverAll))}
      onKeyDown={onKeyDown}
      style={style}
      className={[
        "painel",
        preview && "previa",
        editing && !preview && "editando",
        editing && movable && "livre",
        playing && layout.locked && "travado",
        collapsed && "recolhido",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {editing && live ? (
        <div className="ferramentas" {...stop}>
          <button type="button" className="icone" aria-pressed={layout.locked} aria-label={layout.locked ? `Destravar ${name}` : `Travar ${name}`} title={layout.locked ? "Destravar: volta a mover" : "Travar: não move e o clique vai ao jogo"} onClick={() => onChange?.({ locked: !layout.locked })}>
            {layout.locked ? <LockIcon /> : <UnlockIcon />}
          </button>
          {onSettings ? (
            <button type="button" className="icone" aria-label={`Opções de ${name}`} title="Opções" onClick={onSettings}>
              <GearIcon />
            </button>
          ) : null}
          {onRemove ? (
            <button type="button" className="icone" aria-label={`Tirar ${name} da tela`} title="Tirar da tela (volta pela lista)" onClick={onRemove}>
              <TrashIcon />
            </button>
          ) : null}
        </div>
      ) : null}
      <header
        ref={title}
        className={["titulo", playing && movable && "pega"].filter(Boolean).join(" ")}
        onPointerDown={playing ? (event) => startDrag(event, event.currentTarget.parentElement as HTMLElement) : undefined}
      >
        <span>{name}</span>
        {live ? (
          <span className="acoes" {...stop} {...hoverHandlers(playing && Boolean(layout.locked))}>
            <button
              type="button"
              className="icone recolher"
              aria-expanded={!collapsed}
              aria-label={collapsed ? `Abrir ${name}` : `Recolher ${name}`}
              title={collapsed ? "Abrir" : "Recolher"}
              onClick={() => onChange?.({ collapsed: !collapsed })}
            >
              <ChevronIcon />
            </button>
            {/* No editor, o cadeado fica na barra de ferramentas em cima do painel. */}
            {editing ? null : (
              <button
                type="button"
                className="icone"
                aria-pressed={layout.locked}
                aria-label={layout.locked ? `Destravar ${name}` : `Travar ${name}`}
                title={layout.locked ? "Destravar: volta a mover e a clicar" : "Travar: não move e o clique vai ao jogo"}
                onClick={() => onChange?.({ locked: !layout.locked })}
              >
                {layout.locked ? <LockIcon /> : <UnlockIcon />}
              </button>
            )}
            {onClose && !editing ? (
              <button type="button" className="icone" aria-label={`Fechar ${name}`} title="Fechar (volta pelo editor ou pelo atalho)" onClick={onClose}>
                <CloseIcon />
              </button>
            ) : null}
          </span>
        ) : null}
      </header>
      <div className="corpo">
        {empty && (editing || preview) && !collapsed ? <p className="vazio">Nada para mostrar agora.</p> : null}
        <iframe
          ref={frame}
          title={`${panel.addonName}: ${name}`}
          src={url}
          sandbox={panelSandbox(url, window.location.origin)}
          referrerPolicy="no-referrer"
          // Só escrever na área de transferência (o "Copiar" de uma build), e o navegador só deixa logo depois de um
          // clique da pessoa. Ler continua fechado: o texto copiado só chega pelo atalho, pelo host.
          allow="clipboard-write"
          style={{ height: frameHeight }}
        />
        {editing ? <div className="capa" /> : null}
      </div>
      {editing && movable ? (
        <>
          <span data-resize={resizeSide(layout.x)} className={`alca ${resizeSide(layout.x) === "left" ? "esquerda" : "direita"}`} title="Tamanho" />
          {/* Dois cliques numa borda soltam o limite: a largura volta à do addon e a altura, à do conteúdo. */}
          <span
            data-size="w"
            className={`borda largura ${resizeSide(layout.x) === "left" ? "esquerda" : "direita"}`}
            title="Largura (dois cliques voltam à do addon)"
            onDoubleClick={() => onChange?.({ width: undefined })}
          />
          <span data-size="h" className={layout.growUp ? "borda altura topo" : "borda altura"} title="Altura máxima (dois cliques soltam: o painel mostra tudo)" onDoubleClick={() => onChange?.({ height: undefined })} />
        </>
      ) : null}
    </section>
  );
}
