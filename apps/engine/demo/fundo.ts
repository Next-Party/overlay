import { connectPanel } from "@overlay/kit/painel";

// A página de fundo: sem tela, fica aberta enquanto o addon está instalado. Aqui ela só conta e avisa as notas; num
// addon de verdade é onde fica o vigia (ler um log a cada 2 s, acompanhar uma rota).
const page = connectPanel({ autoHeight: false });
let count = 0;
page.onInit(() => {
  setInterval(() => page.send({ count: ++count }, "notas"), 2000);
});
