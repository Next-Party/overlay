import { connectPanel, showRows } from "@overlay/kit/painel";

// Uma tabela de exemplo que usa todo tipo de opção do cartão: colunas escolhidas e na ordem marcada (multi), linhas
// (quantas aparecem de uma vez; o resto rola), ordem, filtro, cabeçalho e a cor do destaque, que só aparece com o
// destaque ligado (showIf).
const app = document.getElementById("app")!;
const panel = connectPanel({ autoWidth: true });

interface Pilot {
  nome: string;
  corp: string;
  perigo: number;
  naves: string;
  marcas: string;
  chegou: number;
  azul: boolean;
}

const PILOTOS: Pilot[] = [
  { nome: "Vaelith", corp: "Goonswarm", perigo: 92, naves: "Sabre", marcas: "★", chegou: 3, azul: false },
  { nome: "Murtugh", corp: "Pandemic", perigo: 81, naves: "Loki", marcas: "", chegou: 1, azul: false },
  { nome: "Iquitos", corp: "NextParty", perigo: 12, naves: "Venture", marcas: "✓", chegou: 5, azul: true },
  { nome: "Nesquik", corp: "Brave", perigo: 64, naves: "Cerberus", marcas: "", chegou: 2, azul: false },
  { nome: "Baltarsar", corp: "NextParty", perigo: 5, naves: "Heron", marcas: "✓", chegou: 4, azul: true },
  { nome: "Sylwen", corp: "Fraternity", perigo: 47, naves: "Stratios", marcas: "", chegou: 6, azul: false },
  { nome: "Kaneki", corp: "Brave", perigo: 38, naves: "Vexor", marcas: "", chegou: 7, azul: false },
  { nome: "Torvin", corp: "Pandemic", perigo: 73, naves: "Legion", marcas: "★", chegou: 8, azul: false },
  { nome: "Nyxara", corp: "NextParty", perigo: 9, naves: "Astero", marcas: "✓", chegou: 9, azul: true },
  { nome: "Hex", corp: "Goonswarm", perigo: 56, naves: "Hecate", marcas: "", chegou: 10, azul: false },
];

const TITULOS: Record<string, string> = { perigo: "Perigo", corp: "Corp", naves: "Nave", marcas: "Marca" };

function cell(pilot: Pilot, column: string): string {
  return column === "perigo" ? `${pilot.perigo}%` : String(pilot[column as keyof Pilot] ?? "");
}

function render(): void {
  const options = panel.state?.options ?? {};
  const columns = Array.isArray(options.colunas) ? options.colunas : ["perigo", "naves"];
  const order = String(options.ordem ?? "perigo");
  const rows = Number(options.linhas ?? 5);
  const list = options["so-ameacas"] === true ? PILOTOS.filter((pilot) => !pilot.azul) : [...PILOTOS];
  list.sort((a, b) => (order === "nome" ? a.nome.localeCompare(b.nome) : order === "chegada" ? a.chegou - b.chegou : b.perigo - a.perigo));

  // O cabeçalho fica numa tabela à parte, fora da caixa que rola: as linhas somem no degradê da borda, nunca por trás
  // dele. As duas tabelas têm as mesmas colunas fixas, então tudo fica alinhado.
  const titles = ["Piloto", ...columns.map((column) => TITULOS[column] ?? column)];
  const colgroup = () => {
    const group = document.createElement("colgroup");
    for (const [index] of titles.entries()) group.appendChild(Object.assign(document.createElement("col"), { className: index === 0 ? "nome" : "" }));
    return group;
  };
  const parts: HTMLElement[] = [];
  if (options.cabecalho !== false) {
    const head = document.createElement("table");
    head.className = "tabela";
    head.append(colgroup());
    const row = head.createTHead().insertRow();
    for (const title of titles) row.appendChild(Object.assign(document.createElement("th"), { textContent: title }));
    parts.push(head);
  }
  const table = document.createElement("table");
  table.className = "tabela";
  table.append(colgroup());
  const body = table.createTBody();
  for (const pilot of list) {
    const row = body.insertRow();
    row.insertCell().textContent = pilot.nome;
    for (const column of columns) row.insertCell().textContent = cell(pilot, column);
    if (options.destaque === true && pilot.perigo >= 80) row.style.color = String(options["cor-destaque"] ?? "");
  }
  // Todas as linhas vão para a tabela; "Linhas" diz quantas aparecem de uma vez e o resto rola por dentro (no máximo,
  // "Todas", nada rola).
  const box = document.createElement("div");
  box.append(table);
  parts.push(box);
  app.replaceChildren(...parts);
  showRows(box, rows >= MAX_LINHAS ? 0 : rows);
}

/** O máximo da opção "Linhas" no manifesto: lá ele aparece como "Todas". */
const MAX_LINHAS = 10;

panel.onState(render);
render();
