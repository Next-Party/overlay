import { connectPanel } from "@overlay/kit/painel";

// Um relógio: mostra a hora e o estado que o motor manda (editor aberto, prévia) e segue as opções do cartão.
const app = document.getElementById("app")!;
const panel = connectPanel();

function render(): void {
  const now = new Date();
  const state = panel.state;
  const note = state?.preview ? "prévia" : state?.editing ? "editor aberto" : "no jogo";
  app.innerHTML = "";
  const time = document.createElement("p");
  time.className = "forte";
  const options = state?.options ?? {};
  time.textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", ...(options.segundos === false ? {} : { second: "2-digit" }), hour12: options.formato === "12h" });
  if (typeof options.letra === "number") time.style.fontSize = `${options.letra}px`;
  const info = document.createElement("p");
  info.className = "fraco";
  info.textContent = `${note} · ${state?.scale ?? 100}%`;
  app.append(time, info);
}

panel.onState(render);
render();
setInterval(render, 1000);
