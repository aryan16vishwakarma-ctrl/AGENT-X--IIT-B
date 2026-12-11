import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Group } from "three";
import { Float } from "@react-three/drei/core/Float";

function AgentHologram() {
  const g = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);

  const nodes = useMemo(
    () => [
      [1.45, 0.35, 0.4],
      [-1.35, -0.45, 0.6],
      [0.45, 1.4, -0.5],
      [-0.5, -1.35, -0.4],
      [1.1, -1.0, 0.65],
      [-1.05, 1.05, 0.55],
    ],
    [],
  );

  useFrame((_, dt) => {
    if (g.current) {
      const speed = hovered ? 0.38 : 0.19;
      g.current.rotation.y += dt * speed;
      g.current.rotation.z += dt * 0.04;
    }
  });

  return (
    <group
      ref={g}
      rotation={[0.32, 0, 0.16]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Inner armored core */}
      <mesh>
        <icosahedronGeometry args={[0.98, 2]} />
        <meshStandardMaterial
          color="#051c10"
          metalness={0.82}
          roughness={0.18}
          flatShading
        />
      </mesh>

      {/* Geodesic Matrix wireframe */}
      <mesh>
        <icosahedronGeometry args={[1.04, 2]} />
        <meshBasicMaterial
          color="#00FF66"
          wireframe
          transparent
          opacity={hovered ? 0.72 : 0.45}
        />
      </mesh>

      {/* Agent cybernetic visor / shield ring */}
      <mesh rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[1.22, 0.025, 12, 80]} />
        <meshStandardMaterial
          color="#00E5FF"
          emissive="#00E5FF"
          emissiveIntensity={0.6}
        />
      </mesh>

      {/* Orbital verification rings */}
      {[1.48, 1.74, 1.96].map((r, i) => (
        <mesh key={r} rotation={[1.15 + i * 0.28, 0.3 + i * 0.4, i * 0.42]}>
          <torusGeometry args={[r, 0.011, 8, 120]} />
          <meshBasicMaterial
            color={i === 1 ? "#00E5FF" : i === 2 ? "#6BFF83" : "#00FF66"}
            transparent
            opacity={0.75}
          />
        </mesh>
      ))}

      {/* Orbiting agent telemetry nodes */}
      {nodes.map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]}>
          <octahedronGeometry args={[0.075, 0]} />
          <meshBasicMaterial color={idx % 2 === 0 ? "#00FF66" : "#00E5FF"} />
        </mesh>
      ))}
    </group>
  );
}

export default function Core() {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 5.4], fov: 48 }}>
      <ambientLight intensity={1.8} />
      <pointLight position={[3, 3, 4]} intensity={45} color="#00FF66" />
      <pointLight position={[-3, -2, 2]} intensity={32} color="#00E5FF" />
      <Float speed={1.3} rotationIntensity={0.14} floatIntensity={0.32}>
        <AgentHologram />
      </Float>
    </Canvas>
  );
}
