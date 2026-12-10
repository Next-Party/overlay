import { type OptionValue, readSavedOptions } from "./opcoes.ts";

/**
 * Onde cada painel fica e como aparece. A posição é fração do espaço livre (0 = encostado à esquerda ou em cima,
 * 1 = à direita ou embaixo), não pixel: o mesmo layout vale em qualquer monitor e resolução.
 */
export interface PanelLayout {
  x: number;
  y: number;
  /** Tamanho em %, de 60 a 200. */
  scale: number;
  /** Opacidade do fundo em %, de 10 a 100 (o "Fundo" do cartão de opções). */
  opacity: number;
  /** Opacidade do painel inteiro, conteúdo junto, em %, de 20 a 100 (a "Opacidade" do cartão). Sem ela, 100. */
  alpha?: number;
  /**
   * Cresce para cima: a base do painel fica presa e ele cresce em direção ao topo. Aí o `y` é onde fica a base, em
   * fração da altura da tela (e não do espaço livre): o painel que muda de altura não sai do lugar.
   */
  growUp?: boolean;
  visible: boolean;
  /** Travado: não arrasta nem muda de tamanho. */
  locked: boolean;
  /** Largura escolhida em px (antes do `scale`); sem ela, a do manifesto. */
  width?: number;
  /** Altura máxima escolhida em px (antes do `scale`); passou dela, o painel rola por dentro. Sem ela, a do conteúdo. */
  height?: number;
  /** Recolhido: só a barra de título aparece; o painel segue vivo por baixo. */
  collapsed?: boolean;
  /** O que a pessoa escolheu nas opções que o addon declarou para o painel (`settings`). */
  options?: Record<string, OptionValue>;
}

/** Os limites da largura e da altura escolhidas, em px. */
export const SIZE_LIMITS = { width: [160, 1600], height: [60, 1400] } as const;

/** O teto da largura que o conteúdo pede, em fração da largura da tela (o painel no tamanho escolhido). */
export const AUTO_WIDTH_SHARE = 0.6;

/**
 * A largura do painel em px (antes do `scale`): a que a pessoa escolheu pela borda; sem ela, exatamente a que o
 * conteúdo pediu (`autoWidth`), nem mais estreita que a barra de título inteira (`floor`: o nome e os botões sem
 * cortar) nem mais larga que 60% da tela; sem nada disso (painel sem `autoWidth`, ou antes da medida), a do manifesto.
 */
export function panelWidth(manifest: number, chosen: number | undefined, natural: number | undefined, areaWidth: number, scale: number, floor = 0): number {
  if (chosen !== undefined) return chosen;
  if (natural === undefined || !Number.isFinite(natural)) return manifest;
  const cap = Math.max(floor, Math.floor((areaWidth * AUTO_WIDTH_SHARE) / Math.max(0.1, scale / 100)));
  return Math.round(Math.min(SIZE_LIMITS.width[1], Math.max(floor, Math.min(natural, cap))));
}

/** O layout de todos os painéis, pela chave `addon/painel`. */
export type Layout = Record<string, PanelLayout>;

export const LAYOUT_LIMITS = { x: [0, 1], y: [0, 1], scale: [60, 200], opacity: [10, 100], alpha: [20, 100] } as const;

/** O jeito padrão; o lugar padrão vem do manifesto. */
export const DEFAULT_LOOK = { scale: 100, opacity: 80, visible: true, locked: false } as const;

/** O passo das setas do teclado no editor. */
export const NUDGE_STEP = 0.02;

export const PANEL_ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -NUDGE_STEP, y: 0 },
  ArrowRight: { x: NUDGE_STEP, y: 0 },
  ArrowUp: { x: 0, y: -NUDGE_STEP },
  ArrowDown: { x: 0, y: NUDGE_STEP },
};

export function panelKey(addon: string, panel: string): string {
  return `${addon}/${panel}`;
}

export function clamp(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Lê o layout guardado só para os painéis instalados (`defaults` traz o lugar do manifesto de cada um). Cada valor
 * fica dentro do limite, e o que vier estragado volta ao padrão: um layout ruim nunca some com um painel da tela.
 */
export function readLayout(raw: string | null, defaults: Record<string, { x: number; y: number }>): Layout {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) saved = parsed as Record<string, unknown>;
  } catch {
    // Estragado: vale o padrão.
  }
  const layout: Layout = {};
  for (const [key, place] of Object.entries(defaults)) {
    const panel: PanelLayout = { x: clamp(place.x, LAYOUT_LIMITS.x), y: clamp(place.y, LAYOUT_LIMITS.y), ...DEFAULT_LOOK };
    const from = saved[key];
    if (typeof from === "object" && from !== null) {
      const values = from as Record<string, unknown>;
      for (const name of ["x", "y", "scale", "opacity"] as const) {
        const value = values[name];
        if (typeof value === "number" && Number.isFinite(value)) panel[name] = clamp(value, LAYOUT_LIMITS[name]);
      }
      for (const name of ["visible", "locked"] as const) if (typeof values[name] === "boolean") panel[name] = values[name];
      if (values.collapsed === true) panel.collapsed = true;
      if (values.growUp === true) panel.growUp = true;
      if (typeof values.alpha === "number" && Number.isFinite(values.alpha)) panel.alpha = Math.round(clamp(values.alpha, LAYOUT_LIMITS.alpha));
      const options = readSavedOptions(values.options);
      if (options) panel.options = options;
      for (const name of ["width", "height"] as const) {
        const value = values[name];
        if (typeof value === "number" && Number.isFinite(value)) panel[name] = Math.round(clamp(value, SIZE_LIMITS[name]));
      }
    }
    layout[key] = panel;
  }
  return layout;
}

/** Junta a mudança e devolve o painel dentro dos limites. */
export function changePanel(current: PanelLayout, change: Partial<PanelLayout>): PanelLayout {
  const next = { ...current, ...change };
  return {
    ...next,
    x: clamp(next.x, LAYOUT_LIMITS.x),
    y: clamp(next.y, LAYOUT_LIMITS.y),
    scale: Math.round(clamp(next.scale, LAYOUT_LIMITS.scale)),
    opacity: Math.round(clamp(next.opacity, LAYOUT_LIMITS.opacity)),
    alpha: next.alpha === undefined ? undefined : Math.round(clamp(next.alpha, LAYOUT_LIMITS.alpha)),
    // Sem valor, volta ao padrão (a largura do manifesto, a altura do conteúdo).
    width: next.width === undefined ? undefined : Math.round(clamp(next.width, SIZE_LIMITS.width)),
    height: next.height === undefined ? undefined : Math.round(clamp(next.height, SIZE_LIMITS.height)),
  };
}

/**
 * O lugar do painel dentro da área: `left/top` em % e o `translate` do mesmo tanto para trás. Com x = 1 o painel
 * encosta na direita, qualquer que seja a largura dele ou da tela. O tamanho cresce a partir desse mesmo ponto.
 * Crescendo para cima, a base fica em `y` e o painel sobe dali.
 */
export function placePanel({ x, y, growUp }: { x: number; y: number; growUp?: boolean }, scale = 1): { left: string; top: string; transform: string; transformOrigin: string } {
  if (growUp) {
    return {
      left: `${x * 100}%`,
      top: `${y * 100}%`,
      transform: `translate(${-x * 100}%, -100%) scale(${scale})`,
      transformOrigin: `${x * 100}% 100%`,
    };
  }
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    transform: `translate(${-x * 100}%, ${-y * 100}%) scale(${scale})`,
    transformOrigin: `${x * 100}% ${y * 100}%`,
  };
}

interface Size {
  width: number;
  height: number;
}

/** Crescendo para cima, a base vai do fim do painel (o topo encostado em cima) até o fim da tela. */
function baseLimits(area: Size, panel: Size): readonly [number, number] {
  return [Math.min(1, panel.height / Math.max(1, area.height)), 1];
}

/**
 * Arrastar: o deslocamento do mouse vira fração do espaço livre (a área menos o painel). Crescendo para cima, o `y` é a
 * base em fração da tela inteira.
 */
export function dragTo(start: { x: number; y: number; growUp?: boolean }, delta: { dx: number; dy: number }, area: Size, panel: Size): { x: number; y: number } {
  return {
    x: clamp(start.x + delta.dx / Math.max(1, area.width - panel.width), LAYOUT_LIMITS.x),
    y: start.growUp ? clamp(start.y + delta.dy / Math.max(1, area.height), baseLimits(area, panel)) : clamp(start.y + delta.dy / Math.max(1, area.height - panel.height), LAYOUT_LIMITS.y),
  };
}

/**
 * Liga ou desliga o crescer para cima sem o painel sair do lugar: troca o `y` entre a fração do espaço livre (o topo) e
 * a fração da tela (a base).
 */
export function toggleGrowUp(panel: { y: number; growUp?: boolean }, growUp: boolean, area: Size, size: Size): { y: number; growUp: boolean } {
  if (Boolean(panel.growUp) === growUp) return { y: panel.y, growUp };
  const height = Math.max(1, area.height);
  if (growUp) {
    const bottom = panel.y * Math.max(0, height - size.height) + size.height;
    return { y: clamp(bottom / height, baseLimits(area, size)), growUp };
  }
  const top = panel.y * height - size.height;
  return { y: clamp(top / Math.max(1, height - size.height), LAYOUT_LIMITS.y), growUp };
}

/** O passo da grade do editor, em px. */
export const GRID_STEP = 20;

/** Encaixa o lugar na grade: o canto do painel cai num múltiplo do passo (as bordas da tela também valem). */
export function snapTo(place: { x: number; y: number; growUp?: boolean }, area: Size, panel: Size, step = GRID_STEP): { x: number; y: number } {
  const axis = (fraction: number, free: number) => {
    if (free <= 0) return clamp(fraction, [0, 1]);
    const pixels = fraction * free;
    const snapped = Math.abs(free - pixels) < step / 2 ? free : Math.round(pixels / step) * step;
    return clamp(snapped / free, [0, 1]);
  };
  if (place.growUp) {
    // A base cai num múltiplo do passo (o fim da tela também vale).
    const pixels = place.y * area.height;
    const snapped = Math.abs(area.height - pixels) < step / 2 ? area.height : Math.round(pixels / step) * step;
    return { x: axis(place.x, area.width - panel.width), y: clamp(snapped / Math.max(1, area.height), baseLimits(area, panel)) };
  }
  return { x: axis(place.x, area.width - panel.width), y: axis(place.y, area.height - panel.height) };
}

/**
 * Mudar o tamanho pela alça. O painel cresce a partir do ponto em que está preso (`x`), então só a parte do lado da
 * alça anda com o mouse: com x = 0,25 e a alça à direita, 75% do crescimento fica à direita. A alça fica sempre do
 * lado mais longe da borda, e essa parte nunca é menor que a metade.
 */
export function resizeTo(start: { x: number; scale: number }, dx: number, width: number, side: "left" | "right"): number {
  const share = Math.max(0.5, side === "right" ? 1 - start.x : start.x);
  const grown = (side === "right" ? dx : -dx) / share;
  return Math.round(clamp((start.scale * (width + grown)) / Math.max(1, width), LAYOUT_LIMITS.scale));
}

/** A alça fica do lado mais longe da borda. */
export function resizeSide(x: number): "left" | "right" {
  return x > 0.5 ? "left" : "right";
}

/** O passo da seta, ou nada se a tecla não é seta ou o painel está travado. */
export function nudge(panel: PanelLayout, key: string): { x: number; y: number } | null {
  const arrow = PANEL_ARROWS[key];
  if (!arrow || panel.locked) return null;
  return { x: clamp(panel.x + arrow.x, LAYOUT_LIMITS.x), y: clamp(panel.y + arrow.y, LAYOUT_LIMITS.y) };
}

/**
 * Onde abrir o cartão de opções, longe do painel: do outro lado da tela ou, com ele no meio, em cima ou embaixo.
 */
export function settingsSide({ x, y }: { x: number; y: number }): "left" | "right" | "top" | "bottom" {
  if (x > 0.3 && x < 0.7) return y > 0.5 ? "top" : "bottom";
  return x > 0.5 ? "left" : "right";
}

/** Distância entre o painel e o cartão de opções, e entre o cartão e a borda da tela. */
const SETTINGS_GAP = 12;

/**
 * Onde abre o cartão de opções: colado ao painel (o retângulo dele na tela), à direita se couber, senão à esquerda,
 * alinhado ao topo dele; painel largo demais para os lados ganha o cartão embaixo ou em cima. Sempre dentro da tela.
 */
export function placeSettings(panel: { left: number; top: number; right: number; bottom: number }, card: Size, area: Size): { left: number; top: number } {
  const fit = (value: number, size: number, total: number) => Math.max(SETTINGS_GAP, Math.min(value, total - size - SETTINGS_GAP));
  const right = panel.right + SETTINGS_GAP;
  const left = panel.left - SETTINGS_GAP - card.width;
  if (right + card.width <= area.width - SETTINGS_GAP) return { left: right, top: fit(panel.top, card.height, area.height) };
  if (left >= SETTINGS_GAP) return { left, top: fit(panel.top, card.height, area.height) };
  const below = panel.bottom + SETTINGS_GAP;
  const top = below + card.height <= area.height - SETTINGS_GAP ? below : panel.top - SETTINGS_GAP - card.height;
  return { left: fit(panel.left, card.width, area.width), top: fit(top, card.height, area.height) };
}
