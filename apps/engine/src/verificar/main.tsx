import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// As variáveis do tema padrão até a página aplicar o escolhido; o visual do card é o mesmo do motor.
import "../../../../temas/padrao/tema.css";
import "../engine.css";
import "./verificar.css";
import { Verificador } from "./Verificador.tsx";

createRoot(document.getElementById("verificar")!).render(
  <StrictMode>
    <Verificador />
  </StrictMode>,
);
