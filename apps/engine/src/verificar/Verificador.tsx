import { applyThemeVariables, DEFAULT_LOOK, type InstalledPanel, type OptionValue, type PanelLayout, type PanelState, panelOptions, parseThemeCss, type ThemeVariables } from "@overlay/kit";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { FitPreview } from "../FitPreview.tsx";
import { PanelFrame } from "../PanelFrame.tsx";
import { PanelRouter } from "../panel-router.ts";
import { SettingsList } from "../SettingsCard.tsx";
import { type Height, PREVIEW } from "../tipos.ts";
import { type Check, checkManifest, checkPanel, type ManifestReport, type PanelProbe } from "./checks.ts";

/** Os temas do repositório, lidos no build: a prévia aparece com as cores de verdade. */
const THEMES: Record<string, ThemeVariables> = Object.fromEntries(
  Object.entries(import.meta.glob<string>("../../../../temas/*/tema.css", { query: "?raw", import: "default", eager: true })).flatMap(([path, css]) => {
    const parsed = parseThemeCss(css);
    const id = /temas\/([^/]+)\/tema\.css$/.exec(path)?.[1];
    return parsed.ok && id ? [[id, parsed.value]] : [];
  }),
);

/** A altura que a prévia ocupa no máximo: painel mais alto é reduzido até caber. */
const PREVIEW_ROOM = 420;

/** Quanto esperar o painel responder ao abrir. */
const CONNECT_MS = 8000;
/** Depois de conectado, quanto esperar a altura assentar (a prévia pode carregar o exemplo). */
const SETTLE_MS = 2500;

const ICON: Record<Check["status"], string> = { ok: "✓", falta: "✕", aviso: "!", info: "i" };
const STATUS_LABEL: Record<Check["status"], string> = { ok: "Pronto", falta: "Falta", aviso: "Atenção", info: "Informação" };

function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="conferencia">
      {checks.map((check) => (
        <li key={check.label} data-status={check.status}>
          <span className="marca" aria-label={STATUS_LABEL[check.status]} title={STATUS_LABEL[check.status]}>
            {ICON[check.status]}
          </span>
          <div>
            <strong>{check.label}</strong>
            <p>{check.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * A página de verificação: quem escreve um addon cola o endereço do manifesto (ou o próprio manifesto) e vê a lista de
 * conferência do guia marcada, painel por painel, com a prévia de verdade e as opções do cartão para mexer.
 */
export function Verificador() {
  const initial = new URLSearchParams(window.location.search).get("url") ?? "";
  const [url, setUrl] = useState(initial);
  const [pasted, setPasted] = useState("");
  const [themeId, setThemeId] = useState(THEMES.padrao ? "padrao" : (Object.keys(THEMES)[0] ?? ""));
  const [report, setReport] = useState<(ManifestReport & { url: string; run: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const theme = useMemo(() => THEMES[themeId] ?? {}, [themeId]);
  const applied = useRef<string[]>([]);

  useEffect(() => {
    applied.current = applyThemeVariables(document.documentElement, theme, applied.current);
  }, [theme]);

  async function verify(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    setReport(null);
    const base = url.trim();
    if (pasted.trim()) {
      // Colado: os endereços relativos valem a partir do endereço informado (ou desta página, sem ele).
      setReport({ ...checkManifest(pasted, base || window.location.href), url: base || window.location.href, run: Date.now() });
      return;
    }
    if (!base) {
      setError("Informe o endereço do manifesto ou cole o manifesto.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(base, { cache: "no-store" });
      if (!response.ok) throw new Error(`o servidor respondeu ${response.status}`);
      setReport({ ...checkManifest(await response.text(), response.url || base), url: response.url || base, run: Date.now() });
    } catch (failure) {
      setError(
        `Não deu para ler o manifesto (${failure instanceof Error ? failure.message : "erro"}). O servidor do addon precisa liberar o CORS do manifesto para outros sites (o host também lê de outra origem). Para conferir mesmo assim, cole o manifesto abaixo.`,
      );
    } finally {
      setLoading(false);
    }
  }

  // Aberta com ?url=, confere na hora.
  useEffect(() => {
    if (!initial) return;
    const timer = setTimeout(() => void verify(), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="verificador">
      <header className="cabeca">
        <h1>Verificar um addon do overlay</h1>
        <p>
          Cole o endereço do manifesto do seu addon. A página abre cada painel como o overlay abriria e marca a lista de conferência do{" "}
          <a href="https://github.com/Next-Party/overlay/blob/main/docs/guia-do-painel.md" target="_blank" rel="noreferrer">
            guia do painel
          </a>
          : o que está pronto, o que falta e o que acontece sem cada parte.
        </p>
      </header>

      <form className="formulario" onSubmit={verify}>
        <label>
          <span>Endereço do manifesto</span>
          <input type="url" placeholder="https://meu-addon.example/manifest.json" value={url} onChange={(event) => setUrl(event.target.value)} />
        </label>
        <details>
          <summary>Ou cole o manifesto</summary>
          <textarea rows={8} placeholder='{ "id": "meu-addon", … }' value={pasted} onChange={(event) => setPasted(event.target.value)} />
          <p className="dica">Os endereços relativos do manifesto valem a partir do endereço acima.</p>
        </details>
        <div className="linha-form">
          <label>
            <span>Tema da prévia</span>
            <select value={themeId} onChange={(event) => setThemeId(event.target.value)}>
              {Object.keys(THEMES).map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="botao principal" disabled={loading}>
            {loading ? "Lendo…" : "Verificar"}
          </button>
        </div>
      </form>

      {error ? <p className="erro">{error}</p> : null}

      {report ? (
        <>
          <section className="bloco">
            <h2>Manifesto</h2>
            <CheckList checks={report.checks} />
          </section>
          {report.panels.map((panel) => (
            <PanelCheck key={`${report.run}:${panel.key}`} panel={panel} theme={theme} />
          ))}
          {report.panels.length > 0 ? (
            <section className="bloco">
              <h2>Confira você mesmo</h2>
              <p className="dica">A página não enxerga dentro do painel (outra origem). Olhe a prévia acima:</p>
              <ul className="lembretes">
                <li>O fundo do painel é transparente: o motor pinta o fundo com a opacidade que a pessoa escolhe.</li>
                <li>As cores vêm das variáveis do tema (var(--overlay-…)): troque o tema da prévia e veja o painel acompanhar.</li>
                <li>Mover, travar, recolher, tamanho e opacidade são do motor: o painel não refaz nada disso.</li>
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

/** Um painel do addon: abre a cópia da prévia (à mostra) e a cópia sem dados (escondida), mede e marca a lista. */
function PanelCheck({ panel, theme }: { panel: InstalledPanel; theme: ThemeVariables }) {
  const router = useMemo(() => new PanelRouter(window.location.origin), []);
  const settings = useMemo(() => panel.panel.settings ?? [], [panel]);
  const [options, setOptions] = useState<Record<string, OptionValue>>(() => panelOptions(settings, undefined));
  const [heights, setHeights] = useState<Record<string, Height>>({});
  const [connected, setConnected] = useState(false);
  const [settled, setSettled] = useState(false);
  const [requests, setRequests] = useState<PanelProbe["requests"]>([]);
  const latest = useRef({ options, theme });
  useEffect(() => {
    latest.current = { options, theme };
  });
  const previewKey = panel.key + PREVIEW;

  const stateOf = (preview: boolean): PanelState => ({
    editing: false,
    visible: true,
    scale: DEFAULT_LOOK.scale,
    opacity: DEFAULT_LOOK.opacity,
    preview,
    ...(settings.length > 0 ? { options: latest.current.options } : {}),
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const found = router.handle(event);
      if (!found) return;
      const { key, message } = found;
      switch (message.type) {
        case "ready":
          setConnected(true);
          router.post(key, { type: "init", addon: panel.addon, panel: panel.panel.id, role: "panel", theme: latest.current.theme, state: stateOf(key === previewKey) });
          return;
        case "height":
          setHeights((current) => ({
            ...current,
            [key]: { height: Math.max(0, message.height), empty: message.empty === true, ...(message.width === undefined ? {} : { width: Math.max(0, Math.min(4000, message.width)) }) },
          }));
          return;
        case "request":
          // Aqui não há host: anota o pedido e responde que é só verificação.
          setRequests((current) => [...current, { name: message.name, data: message.data }]);
          router.post(key, { type: "reply", id: message.id, ok: false, error: "verificação: sem host" });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, panel, previewKey]);

  // Sem resposta no prazo, ou um tempo depois de conectar, a lista fecha.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), connected ? SETTLE_MS : CONNECT_MS);
    return () => clearTimeout(timer);
  }, [connected]);

  // As opções e o tema mudam a prévia na hora.
  useEffect(() => {
    router.post(previewKey, { type: "state", state: stateOf(true) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, router, previewKey]);
  useEffect(() => {
    for (const key of [panel.key, previewKey]) router.post(key, { type: "theme", theme });
  }, [theme, router, panel.key, previewKey]);

  const layout: PanelLayout = { x: 0, y: 0, ...DEFAULT_LOOK, options };
  const probe: PanelProbe = { connected, previewHeight: heights[previewKey]?.height ?? null, liveHeight: heights[panel.key]?.height ?? null, requests };
  const checks: Check[] = settled ? checkPanel(panel, probe) : [{ label: "Abrindo o painel", status: "info", detail: "Esperando o painel responder e medir." }];

  return (
    <section className="bloco painel-verificado">
      <h2>
        Painel: {panel.panel.name} <span className="fraco">{panel.url}</span>
      </h2>
      <div className="duas-colunas">
        <CheckList checks={checks} />
        <div className="previa-verificada">
          <div className="previa-tela">
            <span className="selo">Prévia</span>
            <FitPreview maxHeight={PREVIEW_ROOM}>
              <PanelFrame panel={panel} frameKey={previewKey} layout={layout} height={heights[previewKey]} editing={false} preview router={router} />
            </FitPreview>
          </div>
          {settings.length > 0 ? (
            <div className="opcoes-verificadas">
              <h3>Opções do painel</h3>
              <SettingsList settings={settings} all={settings} values={panelOptions(settings, options)} onChange={(id, value) => setOptions((current) => ({ ...current, [id]: value }))} />
            </div>
          ) : null}
        </div>
      </div>
      {/* A cópia sem dados, invisível (transparente, e não escondida: o navegador não desenha o quadro de outra origem
          escondido, e ele nunca mediria): mostra se o painel fica vazio quando não há o que mostrar. */}
      <div className="sem-dados" aria-hidden>
        <PanelFrame panel={panel} frameKey={panel.key} layout={layout} height={heights[panel.key]} editing={false} router={router} />
      </div>
    </section>
  );
}
