import { DEFAULT_LOOK, type InstalledPanel, LAYOUT_LIMITS, type PanelLayout, placeSettings } from "@overlay/kit";
import { useLayoutEffect, useRef, useState } from "react";
import { Range, Switch } from "./controls.tsx";
import { type Height, PREVIEW } from "./tipos.ts";
import { CloseIcon, ResetIcon } from "./icons.tsx";
import type { PanelRouter } from "./panel-router.ts";
import { PanelFrame } from "./PanelFrame.tsx";

/**
 * O cartão de opções de um painel: as opções à esquerda e, à direita, a prévia, uma cópia do painel que muda junto
 * com cada opção. Abre colado ao painel, do lado em que couber, sem cobrir o que se está ajustando.
 */
export function SettingsDock({
  panel,
  layout,
  height,
  router,
  onChange,
  onClose,
}: {
  panel: InstalledPanel;
  layout: PanelLayout;
  height: Height | undefined;
  router: PanelRouter;
  onChange: (next: Partial<PanelLayout>) => void;
  onClose: () => void;
}) {
  const name = panel.panel.name;
  const dock = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  // Mede o painel na tela e o próprio cartão ao abrir, quando o painel é arrastado e quando a janela muda. Tamanho e
  // opacidade não movem o cartão: ele sairia de baixo do mouse no meio do arrasto do controle.
  useLayoutEffect(() => {
    const measure = () => {
      const target = document.querySelector(`[data-painel="${CSS.escape(panel.key)}"]`);
      const card = dock.current;
      if (!target || !card) return;
      const next = placeSettings(target.getBoundingClientRect(), { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
      setPlace((current) => (current && current.left === next.left && current.top === next.top ? current : next));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [panel.key, layout.x, layout.y]);

  return (
    <div
      ref={dock}
      className="doca"
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: "hidden" }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <section className="cartao" aria-label={`Opções de ${name}`}>
        <div className="opcoes">
          <header>
            <h2>{name}</h2>
            <button type="button" className="icone" aria-label="Voltar ao padrão" title="Voltar ao padrão" onClick={() => onChange({ scale: DEFAULT_LOOK.scale, opacity: DEFAULT_LOOK.opacity, locked: false, width: undefined, height: undefined })}>
              <ResetIcon />
            </button>
            <button type="button" className="icone" aria-label="Fechar as opções" title="Fechar as opções" onClick={onClose}>
              <CloseIcon />
            </button>
          </header>
          <div className="opcao">
            <span>Mostrar</span>
            <Switch label="Mostrar" checked={layout.visible} onChange={(visible) => onChange({ visible })} />
          </div>
          <div className="opcao">
            <span>Travar</span>
            <Switch label="Travar" checked={layout.locked} onChange={(locked) => onChange({ locked })} />
          </div>
          <Range label="Tamanho" value={layout.scale} min={LAYOUT_LIMITS.scale[0]} max={LAYOUT_LIMITS.scale[1]} disabled={layout.locked} onChange={(scale) => onChange({ scale })} />
          <Range label="Opacidade" value={layout.opacity} min={LAYOUT_LIMITS.opacity[0]} max={LAYOUT_LIMITS.opacity[1]} onChange={(opacity) => onChange({ opacity })} />
        </div>
        <div className="previa-area">
          <div className="previa-tela">
            <span className="selo">Prévia</span>
            <PanelFrame panel={panel} frameKey={panel.key + PREVIEW} layout={layout} height={height} editing={false} preview router={router} />
          </div>
          <p className="dica">A prévia usa os dados de exemplo do addon, se ele tiver.</p>
        </div>
      </section>
    </div>
  );
}
