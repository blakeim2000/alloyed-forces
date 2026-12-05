"use client";
/**
 * WORKSTREAM: 3d-twin
 * Interactive digital twin. Currently renders each component as a box at its
 * mapped position.
 * TODO: real meshes (URDF/GLTF per model), joint animation from live syncs,
 * color components by suspect probability, click -> component detail/failure modes.
 */
import { Canvas } from "@react-three/fiber";
import { Grid, Html, OrbitControls } from "@react-three/drei";
import { useState } from "react";
import type { Component } from "@/lib/types";

const COLORS: Partial<Record<Component["kind"], string>> = {
  actuator: "#f0883e", battery: "#3fb950", camera: "#58a6ff", controller: "#bc8cff", link: "#8b949e",
};

export function TwinViewer({
  components, heat = {}, onSelect,
}: { components: Component[]; heat?: Record<string, number>; onSelect?: (c: Component) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div style={{ height: 480, background: "#0b0e13", borderRadius: 8 }}>
      <Canvas camera={{ position: [1, 1, 1.2], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 3, 2]} />
        <Grid args={[4, 4]} cellColor="#2a313c" sectionColor="#2a313c" />
        {components.map((c) => {
          const h = heat[c.id] ?? 0;
          return (
            <mesh key={c.id} position={[c.position.x, c.position.y, c.position.z]}
              onPointerOver={(e) => { e.stopPropagation(); setHover(c.id); }}
              onPointerOut={() => setHover(null)}
              onClick={(e) => { e.stopPropagation(); onSelect?.(c); }}>
              <boxGeometry args={[c.size.x, c.size.y, c.size.z]} />
              <meshStandardMaterial
                color={h > 0.5 ? "#f85149" : COLORS[c.kind] ?? "#6e7681"}
                emissive={hover === c.id ? "#ffffff" : "#000000"} emissiveIntensity={0.15} />
              {hover === c.id && <Html distanceFactor={2}><div className="panel">{c.name}</div></Html>}
            </mesh>
          );
        })}
        <OrbitControls makeDefault />
      </Canvas>
    </div>
  );
}
