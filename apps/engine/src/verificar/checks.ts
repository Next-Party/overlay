import { type InstalledPanel, type Manifest, missingPermissions, validateManifest } from "@overlay/kit";
import { installedPanels } from "@overlay/kit/host";

/**
 * A lista de conferência da página de verificação (verificar.html), a mesma do docs/guia-do-painel.md: o que o addon
 * entregou, o que falta e o que acontece sem cada parte. Aqui só a regra; quem abre os painéis e mede é o Verificador.
 */

export type CheckStatus = "ok" | "falta" | "aviso" | "info";

export interface Check {
  label: string;
  status: CheckStatus;
  /** O que acontece no overlay (ou o que fazer). */
  detail: string;
}

export interface ManifestReport {
  checks: Check[];
  manifest: Manifest | null;
  panels: InstalledPanel[];
}

/** Confere o manifesto (o texto que veio do endereço ou foi colado) e devolve os painéis que o motor abriria. */
export function checkManifest(text: string, manifestUrl: string): ManifestReport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { manifest: null, panels: [], checks: [{ label: "O manifesto é JSON", status: "falta", detail: "O texto não é JSON válido: o addon não é instalado e nada aparece." }] };
  }
  const result = validateManifest(raw);
  if (!result.ok) {
    return {
      manifest: null,
      panels: [],
      checks: [{ label: "Manifesto válido", status: "falta", detail: `O addon não é instalado e nada aparece. Erros: ${result.errors.join("; ")}.` }],
    };
  }
  const manifest = result.value;
  const checks: Check[] = [{ label: "Manifesto válido", status: "ok", detail: `${manifest.name} ${manifest.version}, para ${manifest.game}.` }];
  checks.push({ label: "Página própria do addon (interface)", status: "ok", detail: `${new URL(manifest.interface, manifestUrl).href}: é onde ficam a configuração grande e o que não cabe sobre o jogo.` });
  if (manifest.panels.length === 0) {
    checks.push({ label: "Painéis sobre o jogo", status: "falta", detail: "A lista panels está vazia: o addon só aparece na página dele, nunca sobre o jogo." });
    return { manifest, panels: [], checks };
  }
  checks.push({ label: 'Permissão "overlay"', status: "ok", detail: "Pedida: o motor pode pôr os painéis sobre o jogo." });
  const panels = installedPanels(manifest, manifestUrl);
  const dropped = manifest.panels.filter((panel) => !panels.some((item) => item.panel.id === panel.id));
  checks.push(
    dropped.length === 0
      ? { label: "Endereço de cada painel", status: "ok", detail: `${panels.length} painel(is) com endereço http(s).` }
      : { label: "Endereço de cada painel", status: "falta", detail: `O motor descarta ${dropped.map((panel) => panel.name).join(", ")}: o endereço precisa ser https (ou http local para desenvolver).` },
  );
  checks.push(
    manifest.background
      ? { label: "Página de fundo", status: "info", detail: "Tem: roda escondida e manda dados aos painéis." }
      : { label: "Página de fundo", status: "info", detail: "Não tem: nada roda com o card escondido. Só precisa se o addon vigia algo (um log, uma rota)." },
  );
  return { manifest, panels, checks };
}

/** O que a página de verificação viu ao abrir um painel: a cópia da prévia e a cópia sem dados. */
export interface PanelProbe {
  /** O painel mandou o "ready" (chamou o connectPanel do kit). */
  connected: boolean;
  /** A altura da cópia da prévia; nula se não chegou. */
  previewHeight: number | null;
  /** A altura da cópia sem dados; nula se não chegou. */
  liveHeight: number | null;
  /** Os pedidos que o painel fez ao host. */
  requests: { name: string; data: unknown }[];
}

/** A lista de conferência de um painel, a partir do que a página viu. */
export function checkPanel(panel: InstalledPanel, probe: PanelProbe): Check[] {
  const checks: Check[] = [];
  if (!probe.connected) {
    checks.push({
      label: "Conecta ao kit (connectPanel)",
      status: "falta",
      detail: "O painel não respondeu: o card fica com 48 px e nada dentro. Confira se a página chama connectPanel() e se o servidor dela deixa abrir em quadro (frame-ancestors).",
    });
    return checks;
  }
  checks.push({ label: "Conecta ao kit (connectPanel)", status: "ok", detail: "Recebe o tema, o estado e informa a altura." });
  checks.push(
    probe.previewHeight !== null && probe.previewHeight > 0
      ? { label: "Exemplo na prévia", status: "ok", detail: `A prévia do cartão de opções mostra um exemplo (${probe.previewHeight} px).` }
      : { label: "Exemplo na prévia", status: "aviso", detail: 'A prévia fica em "Nada para mostrar agora": trate state.preview e mostre dados de exemplo.' },
  );
  checks.push(
    probe.liveHeight === 0
      ? { label: "Sem dados, fica vazio", status: "ok", detail: "Sem dados, o card some fora do editor e volta sozinho quando o conteúdo aparece." }
      : { label: "Sem dados, fica vazio", status: "info", detail: "Sem dados, o card ainda mostra algo. Tudo bem se for de propósito (um botão, um aviso)." },
  );
  const settings = panel.panel.settings ?? [];
  checks.push(
    settings.length > 0
      ? { label: "Opções do painel (settings)", status: "ok", detail: `${settings.length} opção(ões) no cartão, ao lado da prévia. Mexa nelas, embaixo da prévia, para ver o painel mudar.` }
      : { label: "Opções do painel (settings)", status: "info", detail: "Nenhuma: o cartão mostra só as opções do card (mostrar, travar, recolher, opacidade)." },
  );
  const refused = probe.requests.flatMap(({ name, data }) => {
    const missing = missingPermissions(name, data, panel.permissions);
    if (missing === null) return [`${name} (o host não conhece)`];
    return missing.length > 0 ? [`${name} (pede ${missing.join(", ")})`] : [];
  });
  if (refused.length > 0) {
    checks.push({ label: "Pedidos ao host", status: "falta", detail: `O host recusaria: ${[...new Set(refused)].join("; ")}. Declare a permissão no manifesto ou tire o pedido.` });
  } else if (probe.requests.length > 0) {
    checks.push({ label: "Pedidos ao host", status: "ok", detail: `Só o que o manifesto permite: ${[...new Set(probe.requests.map((request) => request.name))].join(", ")}.` });
  }
  return checks;
}
