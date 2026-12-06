import { connectPanel } from "@overlay/kit/painel";

// Um relógio: mostra a hora e o estado que o motor manda (editor aberto, prévia).
const app = document.getElementById("app")!;
const panel = connectPanel();

function render(): void {
  const now = new Date();
  const state = panel.state;
  const note = state?.preview ? "prévia" : state?.editing ? "editor aberto" : "no jogo";
  app.innerHTML = "";
  const time = document.createElement("p");
  time.className = "forte";
  time.textContent = now.toLocaleTimeString("pt-BR");
  const info = document.createElement("p");
  info.className = "fraco";
  info.textContent = `${note} · ${state?.scale ?? 100}%`;
  app.append(time, info);
}

panel.onState(render);
render();
setInterval(render, 1000);
