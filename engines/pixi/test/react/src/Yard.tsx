import { Application, extend, useApplication, useTick } from "@pixi/react";
import { Assets, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import { useEffect, useRef, useState } from "react";

extend({ Container, Graphics, Sprite, Text });

/** What the Scenario reads and sets. */
export interface Running {
  score: number;
  setScore(score: number): void;
  hero: Sprite;
  end(): void;
}

function Things({ end }: { end: () => void }) {
  const { app } = useApplication();
  const [score, setScore] = useState(0);
  const [ball, setBall] = useState(Texture.EMPTY);
  const hero = useRef<Sprite>(null);
  const right = useRef(false);

  useEffect(() => {
    void Assets.load<Texture>("ball.png").then(setBall);
    const down = (e: KeyboardEvent) => {
      right.current ||= e.key === "ArrowRight";
    };
    const up = () => {
      right.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
  useEffect(() => {
    Object.assign(globalThis, { app, game: { score, setScore, hero: hero.current, end } });
  }, [app, score, end]);
  useTick(({ deltaMS }) => {
    if (right.current && hero.current) hero.current.x += deltaMS * 0.1;
  });

  return (
    <pixiContainer label="Yard">
      <pixiGraphics label="Ground" draw={(g) => g.clear().rect(0, 300, 640, 60).fill(0x3c6e47)} />
      <pixiText label="Score" text={`Score ${score}`} style={{ fill: "white" }} x={24} y={20} />
      <pixiSprite ref={hero} label="Hero" texture={ball} anchor={0.5} x={480} y={280} scale={1.5} />
    </pixiContainer>
  );
}

export function Yard() {
  const [over, setOver] = useState(false);
  if (over) return null;
  return (
    <Application background="#203040" width={640} height={360}>
      <Things end={() => setOver(true)} />
    </Application>
  );
}
