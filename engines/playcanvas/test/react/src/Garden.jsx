import { Application, Entity } from "@playcanvas/react";
import { Camera, Light, Render, Script } from "@playcanvas/react/components";
import { useMaterial } from "@playcanvas/react/hooks";
import { useEffect, useState } from "react";
import { Bee } from "./bee";

const PLACES = [-1.5, 0, 1.5, 3];

function Flower({ x, color }) {
  const petals = useMaterial({ diffuse: color });
  return (
    <Entity name="flower" position={[x, 0, 0]}>
      <Entity name="stem" position={[0, 0.5, 0]} scale={[0.1, 1, 0.1]}>
        <Render type="cylinder" />
      </Entity>
      <Entity name="petals" position={[0, 1.1, 0]} scale={[0.6, 0.3, 0.6]}>
        <Render type="sphere" material={petals} />
      </Entity>
    </Entity>
  );
}

export function Garden() {
  const [flowers, setFlowers] = useState(3);
  useEffect(() => {
    globalThis.game = { ...globalThis.game, flowers, setFlowers };
  }, [flowers]);
  return (
    <>
      <Application>
        <Entity name="camera" position={[0, 2, 7]} rotation={[-8, 0, 0]}>
          <Camera clearColor="#3f7fbf" />
        </Entity>
        <Entity name="sun" rotation={[45, 20, 0]}>
          <Light type="directional" intensity={1.3} />
        </Entity>
        {PLACES.slice(0, flowers).map((x, i) => (
          <Flower key={x} x={x} color={i % 2 ? "#f0c020" : "#e05080"} />
        ))}
        <Entity name="bee" position={[-3, 1.8, 0.5]} scale={[0.4, 0.4, 0.4]}>
          <Render type="capsule" />
          <Script script={Bee} speed={2} />
        </Entity>
      </Application>
      <h1>{flowers} flowers</h1>
    </>
  );
}
