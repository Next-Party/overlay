import { connectPanel } from "@overlay/kit/painel";

// A interface do addon: a página própria dele, que o host abre onde quiser (aqui, numa janela nova).
const app = document.getElementById("app")!;
const page = connectPanel();
app.innerHTML = "<h1>Demonstração</h1><p>A interface do addon. O botão manda uma nota para o painel Notas pelo host.</p>";
const button = document.createElement("button");
button.type = "button";
button.textContent = "Mandar nota ao painel";
button.onclick = () => page.send(`da interface, ${new Date().toLocaleTimeString("pt-BR")}`, "notas");
app.append(button);
