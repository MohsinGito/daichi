// A Paper game is its page, its code and Paper itself, as they are.
import { cpSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
for (const part of ["index.html", "src", "paper"])
  cpSync(part, `dist/${part}`, { recursive: true });
