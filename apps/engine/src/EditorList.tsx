import { type InstalledPanel, LAYOUT_LIMITS, type Layout, type PanelLayout, type Shortcuts } from "@overlay/kit";
import { Range, Switch } from "./controls.tsx";
import { GearIcon, LockIcon } from "./icons.tsx";

/**
 * A lista dos painéis no editor: mostrar, travar, tamanho e opacidade de cada um, e a engrenagem que abre o cartão de
 * opções com a prévia. "Concluir" (ou Esc) devolve o jogo.
 */
export function EditorList({
  panels,
  layout,
  shortcuts,
  onChange,
  onSettings,
  onDone,
}: {
  panels: InstalledPanel[];
  layout: Layout;
  shortcuts: Shortcuts;
  onChange: (key: string, next: Partial<PanelLayout>) => void;
  onSettings: (key: string) => void;
  onDone: () => void;
}) {
  return (
    <aside className="lista" aria-label="Painéis sobre o jogo" onPointerDown={(event) => event.stopPropagation()}>
      <h1>Painéis sobre o jogo</h1>
      {panels.length === 0 ? <p className="dica">Nenhum addon instalado pôs painel aqui.</p> : null}
      <ul>
        {panels.map((panel) => {
          const place = layout[panel.key];
          if (!place) return null;
          const name = panel.panel.name;
          return (
            <li key={panel.key}>
              <div className="linha">
                <span className="nome">
                  {name} <span className="addon">· {panel.addonName}</span>
                </span>
                <button type="button" className="icone" aria-label={`Opções de ${name}`} title={`Opções de ${name}`} onClick={() => onSettings(panel.key)}>
                  <GearIcon />
                </button>
                {place.visible ? (
                  <button
                    type="button"
                    className="icone"
                    aria-pressed={place.locked}
                    aria-label={`Travar ${name}`}
                    title={`Travar ${name}`}
                    onClick={() => onChange(panel.key, { locked: !place.locked })}
                  >
                    <LockIcon />
                  </button>
                ) : null}
                <Switch label={`Mostrar ${name}`} checked={place.visible} onChange={(visible) => onChange(panel.key, { visible })} />
              </div>
              {place.visible ? (
                <div className="duas">
                  <Range label="Tamanho" value={place.scale} min={LAYOUT_LIMITS.scale[0]} max={LAYOUT_LIMITS.scale[1]} disabled={place.locked} onChange={(scale) => onChange(panel.key, { scale })} />
                  <Range label="Opacidade" value={place.opacity} min={LAYOUT_LIMITS.opacity[0]} max={LAYOUT_LIMITS.opacity[1]} onChange={(opacity) => onChange(panel.key, { opacity })} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="botoes">
        <button type="button" className="botao principal" onClick={onDone}>
          Concluir
        </button>
      </div>
      <p className="atalhos">
        Arraste para mover; setas ajustam o painel em foco; <kbd>Esc</kbd> sai.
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
    </aside>
  );
}
