import { DEFAULT_LOOK, type InstalledPanel, LAYOUT_LIMITS, type OptionValue, type PanelLayout, type PanelSetting, optionValue, placeSettings } from "@overlay/kit";
import { useLayoutEffect, useRef, useState } from "react";
import { Range, Segmented, Switch } from "./controls.tsx";
import { type Height, PREVIEW } from "./tipos.ts";
import { CloseIcon, ResetIcon } from "./icons.tsx";
import type { PanelRouter } from "./panel-router.ts";
import { FitPreview } from "./FitPreview.tsx";
import { PanelFrame } from "./PanelFrame.tsx";

/** Uma opção que o addon declarou, com o controle do tipo dela. */
export function AddonSetting({ setting, value, onChange }: { setting: PanelSetting; value: OptionValue; onChange: (value: OptionValue) => void }) {
  const hint = setting.hint ? <p className="dica">{setting.hint}</p> : null;
  switch (setting.type) {
    case "toggle":
      return (
        <div>
          <div className="opcao">
            <span>{setting.label}</span>
            <Switch label={setting.label} checked={value === true} onChange={onChange} />
          </div>
          {hint}
        </div>
      );
    case "choice":
      return (
        <div>
          <div className="opcao coluna">
            <span>{setting.label}</span>
            <Segmented label={setting.label} value={String(value)} options={setting.options} onChange={onChange} />
          </div>
          {hint}
        </div>
      );
    case "range":
      return (
        <div>
          <Range label={setting.label} value={Number(value)} min={setting.min} max={setting.max} step={setting.step ?? 1} unit={setting.unit ? ` ${setting.unit}` : ""} onChange={onChange} />
          {hint}
        </div>
      );
  }
}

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
  const settings = panel.panel.settings ?? [];
  const setOption = (id: string, value: OptionValue) => onChange({ options: { ...layout.options, [id]: value } });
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
            <button type="button" className="icone" aria-label="Voltar ao padrão" title="Voltar ao padrão" onClick={() => onChange({ scale: DEFAULT_LOOK.scale, opacity: DEFAULT_LOOK.opacity, locked: false, collapsed: false, width: undefined, height: undefined, options: undefined })}>
              <ResetIcon />
            </button>
            <button type="button" className="icone" aria-label="Fechar as opções" title="Fechar as opções" onClick={onClose}>
              <CloseIcon />
            </button>
          </header>
          {settings.length > 0 ? (
            <div className="grupo">
              <h3>{panel.addonName}</h3>
              {settings.map((setting) => (
                <AddonSetting key={setting.id} setting={setting} value={optionValue(setting, layout.options?.[setting.id])} onChange={(value) => setOption(setting.id, value)} />
              ))}
            </div>
          ) : null}
          <h3>Painel</h3>
          <div className="opcao">
            <span>Mostrar</span>
            <Switch label="Mostrar" checked={layout.visible} onChange={(visible) => onChange({ visible })} />
          </div>
          <div className="opcao">
            <span>Travar</span>
            <Switch label="Travar" checked={layout.locked} onChange={(locked) => onChange({ locked })} />
          </div>
          <div className="opcao">
            <span>Recolhido</span>
            <Switch label="Recolhido" checked={layout.collapsed === true} onChange={(collapsed) => onChange({ collapsed })} />
          </div>
          <p className="dica">Tamanho, largura e altura: puxe o canto e as bordas do painel.</p>
          {layout.height !== undefined ? (
            <div className="opcao">
              <span>{`Altura limitada a ${layout.height} px: o resto rola por dentro`}</span>
              <button type="button" className="botao pequeno" onClick={() => onChange({ height: undefined })}>
                Mostrar tudo
              </button>
            </div>
          ) : null}
          {layout.width !== undefined ? (
            <div className="opcao">
              <span>{`Largura de ${layout.width} px`}</span>
              <button type="button" className="botao pequeno" onClick={() => onChange({ width: undefined })}>
                A do addon
              </button>
            </div>
          ) : null}
          <Range label="Opacidade" value={layout.opacity} min={LAYOUT_LIMITS.opacity[0]} max={LAYOUT_LIMITS.opacity[1]} onChange={(opacity) => onChange({ opacity })} />
        </div>
        <div className="previa-area">
          <div className="previa-tela">
            <span className="selo">Prévia</span>
            {/* A área tem altura fixa (o cartão não cresce com o controle na mão): painel maior é reduzido até caber. */}
            <FitPreview maxHeight={220}>
              <PanelFrame panel={panel} frameKey={panel.key + PREVIEW} layout={layout} height={height} editing={false} preview router={router} />
            </FitPreview>
          </div>
          <p className="dica">A prévia usa os dados de exemplo do addon, se ele tiver.</p>
        </div>
      </section>
    </div>
  );
}
