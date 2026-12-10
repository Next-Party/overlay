import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// `vite build --mode demo`: o motor com o host de teste e os painéis de exemplo, para a demo do GitHub Pages.
const demo = ["dev.html", "demo/interface.html", "demo/relogio.html", "demo/notas.html", "demo/placar.html", "demo/fundo.html"];

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Caminhos relativos: o motor funciona em qualquer pasta do site que o publicar.
  base: "./",
  server: {
    // Só nesta máquina. O ambiente de teste abre os painéis por "localhost" e o motor por "127.0.0.1" (ou o contrário):
    // duas origens, como no uso real, sem expor nada na rede.
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // Painel da mesma origem do motor roda com origem opaca ("null"), e script de módulo vindo de origem opaca precisa
    // de CORS. Só no servidor de desenvolvimento, que só ouve esta máquina; o resto é o padrão do Vite (só local).
    cors: { origin: [/^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/, "null"] },
  },
  build: {
    outDir: mode === "demo" ? "dist-demo" : "dist",
    // O motor e a página de verificação de addons; o ambiente de teste e os painéis de exemplo só entram na demo.
    rollupOptions: { input: ["index.html", "verificar.html", ...(mode === "demo" ? demo : [])] },
  },
}));
