import { connectPanel } from "@overlay/kit/painel";

// As notas: o que chega do host e da página de fundo, e um botão que faz um pedido ao host.
const app = document.getElementById("app")!;
const panel = connectPanel();
const notes: string[] = [];
let count: number | null = null;

function render(): void {
  app.innerHTML = "";
  const status = document.createElement("p");
  status.className = "bom";
  status.textContent = count === null ? "Esperando a página de fundo…" : `Página de fundo: ${count}`;
  const list = document.createElement("ul");
  const shown = notes.length > 0 ? notes : panel.state?.preview ? ["Exemplo de nota", "Outra nota"] : [];
  for (const note of shown) {
    const item = document.createElement("li");
    item.textContent = note;
    list.append(item);
  }
  const ask = document.createElement("button");
  ask.type = "button";
  ask.textContent = "Pedir a hora ao host";
  ask.onclick = () => {
    panel.request("hora").then(
      (answer) => add(`Host: ${String(answer)}`),
      (error: Error) => add(`Recusado: ${error.message}`),
    );
  };
  app.append(status, list, ask);
}

function add(note: string): void {
  notes.unshift(note);
  notes.length = Math.min(notes.length, 5);
  render();
}

panel.onData((data, from) => {
  if (from === "background" && typeof data === "object" && data !== null && "count" in data) {
    count = Number((data as { count: unknown }).count);
    render();
  } else {
    add(`${from ?? "host"}: ${JSON.stringify(data)}`);
  }
});
panel.onState(render);
render();
