import { createRoot } from "react-dom/client";
import { Yard } from "./Yard";

// An element of its own at each start: the test starts a second game in the same page.
createRoot(document.body.appendChild(document.createElement("div"))).render(<Yard />);
