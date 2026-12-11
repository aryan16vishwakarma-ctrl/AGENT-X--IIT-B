import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import { Mesh } from "three";
import { Float } from "@react-three/drei/core/Float";
import type { Item } from "./api";

function BlockCube({
  event,
  index,
  onSelect,
}: {
  event: Item;
  index: number;
  onSelect: (e: Item) => void;
}) {
  const ref = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const isRevoked = event.event.toLowerCase().includes("revoked");
  const color = isRevoked ? "#FFB4AB" : index % 2 === 0 ? "#00FF66" : "#00E5FF";

  useFrame((_, dt) => {
    if (ref.current) {
      ref.current.rotation.x += dt * (hovered ? 0.9 : 0.25);
      ref.current.rotation.y += dt * (hovered ? 1.1 : 0.35);
    }
  });

  const x = (index - 2) * 1.45;
  return (
    <Float speed={1.4} floatIntensity={0.25} rotationIntensity={0.1}>
      <group position={[x, 0, 0]}>
        <mesh
          ref={ref}
          scale={hovered ? 1.18 : 1}
          onClick={() => onSelect(event)}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={[0.85, 0.85, 0.85]} />
          <meshStandardMaterial
            color="#0b1a10"
            metalness={0.7}
            roughness={0.25}
          />
          <lineSegments>
            <edgesGeometry args={[undefined]} />
          </lineSegments>
        </mesh>
        <mesh scale={hovered ? 1.2 : 1.02}>
          <boxGeometry args={[0.86, 0.86, 0.86]} />
          <meshBasicMaterial color={color} wireframe />
        </mesh>
      </group>
    </Float>
  );
}

export default function BlockchainCubes({
  events,
  onSelect,
}: {
  events: Item[];
  onSelect: (e: Item) => void;
}) {
  const shown = events.slice(0, 5);
  if (!shown.length) return null;

  return (
    <div
      className="rounded-md border border-[#2B3B2D] bg-[#050A07] overflow-hidden"
      style={{ height: 190, marginBottom: 16 }}
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.4, 5.2], fov: 46 }}>
        <ambientLight intensity={1.8} />
        <pointLight position={[3, 4, 4]} intensity={36} color="#00FF66" />
        <pointLight position={[-3, -2, 3]} intensity={28} color="#00E5FF" />
        {shown.map((ev, i) => (
          <BlockCube
            key={ev.tx + ev.index}
            event={ev}
            index={i}
            onSelect={onSelect}
          />
        ))}
      </Canvas>
    </div>
  );
}
