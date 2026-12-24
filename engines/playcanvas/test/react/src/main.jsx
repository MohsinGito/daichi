import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Garden } from "./Garden";

const root = createRoot(document.getElementById("root"));
root.render(
  <StrictMode>
    <Garden />
  </StrictMode>,
);

globalThis.game = { ...globalThis.game, end: () => root.unmount() };
