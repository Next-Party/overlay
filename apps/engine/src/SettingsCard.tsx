import {
  type InstalledPanel,
  LAYOUT_LIMITS,
  type OptionValue,
  type PanelLayout,
  type PanelSetting,
  panelOptions,
  placeSettings,
  settingDepth,
  settingShown,
  settingTabs,
  toggleGrowUp,
} from "@overlay/kit";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { ColorPick, MultiChips, Range, Segmented, Switch } from "./controls.tsx";
import { type Height, PREVIEW } from "./tipos.ts";
import { CloseIcon, ResetIcon } from "./icons.tsx";
import type { PanelRouter } from "./panel-router.ts";
import { FitPreview } from "./FitPreview.tsx";
import { PanelFrame } from "./PanelFrame.tsx";

/** O nome da opção, com a dica no balão do (i) quando ela tem uma. */
function Label({ setting }: { setting: PanelSetting }) {
  return (
    <span className="rotulo">
      {setting.label}
      {setting.hint ? (
        <span className="info" title={setting.hint} aria-label={setting.hint} role="img">
          i
        </span>
      ) : null}
    </span>
  );
}

/** Uma opção que o addon declarou, com o controle do tipo dela. */
export function AddonSetting({ setting, value, onChange }: { setting: PanelSetting; value: OptionValue; onChange: (value: OptionValue) => void }) {
  switch (setting.type) {
    case "toggle":
      return (
        <div className="opcao">
          <Label setting={setting} />
          <Switch label={setting.label} checked={value === true} onChange={onChange} />
        </div>
      );
    case "choice":
      // Até 3 escolhas cabem ao lado do nome; mais que isso vão para a linha de baixo.
      return (
        <div className={setting.options.length <= 3 ? "opcao" : "opcao coluna"}>
          <Label setting={setting} />
          <Segmented label={setting.label} value={String(value)} options={setting.options} onChange={onChange} />
        </div>
      );
    case "range":
      return (
        <div>
          <Range
            label={setting.label}
            value={Number(value)}
            min={setting.min}
            max={setting.max}
            step={setting.step ?? 1}
            unit={setting.unit ? ` ${setting.unit}` : ""}
            maxLabel={setting.maxLabel}
            onChange={onChange}
          />
          {setting.hint ? <p className="dica">{setting.hint}</p> : null}
        </div>
      );
    case "multi": {
      const chosen = Array.isArray(value) ? value : [];
      return (
        <div className="opcao coluna">
          <span className="rotulo-linha">
            <Label setting={setting} />
            {setting.max !== undefined ? <span className="contagem">{`${chosen.length} / ${setting.max}`}</span> : null}
          </span>
          <MultiChips label={setting.label} value={chosen} options={setting.options} max={setting.max} ordered={setting.ordered} onChange={onChange} />
        </div>
      );
    }
    case "color":
      return (
        <div className="opcao">
          <Label setting={setting} />
          <ColorPick label={setting.label} value={String(value)} onChange={onChange} />
        </div>
      );
  }
}

/**
 * A lista de opções de uma aba (ou do painel sem abas): as seções com título e linha, e a opção que depende de outra
 * recuada embaixo dela, com o traço. A que depende de outra desligada some.
 */
export function SettingsList({ settings, all, values, onChange }: { settings: PanelSetting[]; all: PanelSetting[]; values: Record<string, OptionValue>; onChange: (id: string, value: OptionValue) => void }) {
  return (
    <>
      {settings.map((setting) => {
        if (!settingShown(setting, all, values)) return null;
        const depth = settingDepth(setting, all);
        return (
          <Fragment key={setting.id}>
            {setting.section ? <h3 className="secao">{setting.section}</h3> : null}
            <div className={depth > 0 ? "dependente" : undefined} style={depth > 1 ? { marginLeft: (depth - 1) * 14 } : undefined}>
              <AddonSetting setting={setting} value={values[setting.id] ?? setting.default} onChange={(value) => onChange(setting.id, value)} />
            </div>
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * O cartão de opções de um painel: o que o addon declarou (o conteúdo) à esquerda, em abas quando são muitas, e, à
 * direita, a prévia, uma cópia do painel que muda junto com cada opção. No fim, a seção "Painel", que é do motor e vale
 * para todo painel: fundo, opacidade e crescer para cima. Mostrar, travar, recolher e o tamanho não estão aqui: ficam
 * nos ícones em cima do painel e nas alças. Abre colado ao painel, do lado em que couber.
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
  const tabs = settingTabs(settings);
  const [tab, setTab] = useState(tabs[0] ?? "");
  const current = tabs.includes(tab) ? tab : (tabs[0] ?? "");
  const values = panelOptions(settings, layout.options);
  const setOption = (id: string, value: OptionValue) => onChange({ options: { ...layout.options, [id]: value } });
  const dock = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // A seção do motor fica no fim da última aba (ou da lista, sem abas), junto do resto que é aparência.
  const lastTab = tabs.at(-1) ?? "";
  const shown = tabs.length > 0 ? settings.filter((setting) => setting.tab === current) : settings;

  // Mede o painel na tela e o próprio cartão ao abrir, quando o painel é arrastado, troca de aba e a janela muda. Os
  // controles não movem o cartão: ele sairia de baixo do mouse no meio do arrasto.
  useLayoutEffect(() => {
    const measure = () => {
      const target = document.querySelector(`[data-painel="${CSS.escape(panel.key)}"]`);
      const card = dock.current;
      if (!target || !card) return;
      const next = placeSettings(target.getBoundingClientRect(), { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
      setPlace((now) => (now && now.left === next.left && now.top === next.top ? now : next));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [panel.key, layout.x, layout.y, current]);

  function growUp(next: boolean) {
    const target = document.querySelector(`[data-painel="${CSS.escape(panel.key)}"]`);
    const size = target?.getBoundingClientRect() ?? { width: 0, height: 0 };
    onChange(toggleGrowUp(layout, next, { width: window.innerWidth, height: window.innerHeight }, { width: size.width, height: size.height }));
  }

  const growHint = "A base do painel fica no lugar e ele cresce em direção ao topo.";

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
            {settings.length > 0 ? (
              <button type="button" className="icone" aria-label="Voltar as opções ao padrão" title="Voltar as opções ao padrão" onClick={() => onChange({ options: undefined })}>
                <ResetIcon />
              </button>
            ) : null}
            <button type="button" className="icone" aria-label="Fechar as opções" title="Fechar as opções" onClick={onClose}>
              <CloseIcon />
            </button>
          </header>
          {tabs.length > 0 ? (
            <div className="abas" role="tablist" aria-label={`Abas de ${name}`}>
              {tabs.map((item) => (
                <button key={item} type="button" role="tab" aria-selected={item === current} onClick={() => setTab(item)}>
                  {item}
                </button>
              ))}
            </div>
          ) : null}
          <div className="lista-opcoes" role={tabs.length > 0 ? "tabpanel" : undefined}>
            {shown.length > 0 ? <SettingsList settings={shown} all={settings} values={values} onChange={setOption} /> : null}
            {current === lastTab ? (
              <>
                <h3 className="secao">Painel</h3>
                <Range label="Fundo" value={layout.opacity} min={LAYOUT_LIMITS.opacity[0]} max={LAYOUT_LIMITS.opacity[1]} onChange={(opacity) => onChange({ opacity })} />
                <Range label="Opacidade" value={layout.alpha ?? 100} min={LAYOUT_LIMITS.alpha[0]} max={LAYOUT_LIMITS.alpha[1]} onChange={(alpha) => onChange({ alpha })} />
                <div className="opcao">
                  <span className="rotulo">
                    Crescer para cima
                    <span className="info" role="img" title={growHint} aria-label={growHint}>
                      i
                    </span>
                  </span>
                  <Switch label="Crescer para cima" checked={layout.growUp === true} onChange={growUp} />
                </div>
              </>
            ) : null}
          </div>
        </div>
        <div className="previa-area">
          <div className="previa-tela">
            <span className="selo">Prévia</span>
            {/* A área tem altura fixa (o cartão não cresce com o controle na mão): painel maior é reduzido até caber. */}
            <FitPreview maxHeight={220}>
              <PanelFrame panel={panel} frameKey={panel.key + PREVIEW} layout={layout} height={height} editing={false} preview router={router} />
            </FitPreview>
          </div>
          <p className="dica">Dados de exemplo, para mostrar o que cada opção muda. No jogo, o painel mostra os seus.</p>
        </div>
      </section>
    </div>
  );
}
