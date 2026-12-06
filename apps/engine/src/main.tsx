import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// O tema padrão vale até o host mandar o dele: o motor nunca aparece sem cor.
import "../../../temas/padrao/tema.css";
import "./engine.css";
import { Engine } from "./Engine.tsx";
import { connectHost } from "./host-link.ts";

createRoot(document.getElementById("motor")!).render(
  <StrictMode>
    <Engine host={connectHost()} />
  </StrictMode>,
);
