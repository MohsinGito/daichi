/**
 * What a typed number field entry means: a plain number or sum (`12`, `10+5*2`, `(3+1)/2`), or a
 * change to the value there now: `+10` adds, `*2` doubles, `/2` halves (also `+=10`, `-=10`).
 * `-10` is minus ten. Null when it isn't a number.
 */
export function evalNumber(typed: string, now: number): number | null {
  let t = typed.trim().replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/");
  if (!t) return null;
  const rel = /^([+\-*/])=/.exec(t) ?? /^([+*/])/.exec(t);
  if (rel) t = `${now}${rel[1]}(${t.slice(rel[0].length)})`;
  return sum(t);
}

/** A sum of + - * / and brackets over plain numbers, or null. */
function sum(text: string): number | null {
  const tokens = text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[+\-*/()]|\S/gi) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const expr = (): number => {
    let v = term();
    while (peek() === "+" || peek() === "-") v = tokens[i++] === "+" ? v + term() : v - term();
    return v;
  };
  const term = (): number => {
    let v = unary();
    while (peek() === "*" || peek() === "/") v = tokens[i++] === "*" ? v * unary() : v / unary();
    return v;
  };
  const unary = (): number => {
    if (peek() === "-") {
      i++;
      return -unary();
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    if (peek() === "(") {
      i++;
      const v = expr();
      if (tokens[i++] !== ")") throw new Error("bracket");
      return v;
    }
    const n = Number(tokens[i++]);
    if (!Number.isFinite(n)) throw new Error("number");
    return n;
  };
  try {
    const v = expr();
    return i === tokens.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** `v` on the field's steps, without float dust (0.1 + 0.2 shows 0.3). */
export function onStep(v: number, step: number): number {
  const decimals = Math.min(10, (String(step).split(".")[1] ?? "").length);
  return Number((Math.round(v / step) * step).toFixed(decimals));
}
