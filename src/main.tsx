import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { setLocale } from "./lib/i18n";
import { loadSettings } from "./lib/settings";
import "./styles/variables.css";
import "./styles/app.css";

setLocale(loadSettings().locale);

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
