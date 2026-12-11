import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Shield } from "lucide-react";
import type { Item } from "./api";

function AgentNode({
  data,
}: {
  data: {
    label: string;
    scope: string;
    active: boolean;
    pulse: boolean;
    delay: number;
  };
}) {
  return (
    <div
      className={
        "agent-node " +
        (data.active ? "" : "inactive ") +
        (data.pulse ? "revoke-pulse" : "")
      }
      style={{ animationDelay: data.delay + "ms" }}
    >
      <Handle type="target" position={Position.Top} />
      <Shield size={16} />
      <div>
        <strong>{data.label}</strong>
        <small>{data.scope}</small>
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { agent: AgentNode };

export default function Network({
  grants,
  agents,
  changed = [],
  select,
}: {
  grants: Item[];
  agents: Item[];
  changed?: number[];
  select: (g: Item) => void;
}) {
  const names = (a: string) =>
    agents.find((x) => x.credential.id === a)?.credential.name || a;
  const nodes: {
    id: string;
    type: string;
    position: { x: number; y: number };
    data: {
      label: string;
      scope: string;
      active: boolean;
      pulse: boolean;
      delay: number;
    };
  }[] = [];
  let leaf = 0;
  function layout(g: Item, level: number): number {
    const kids = grants.filter((c) => c.parent === g.id);
    const xs = kids.map((k) => layout(k, level + 1));
    const x = xs.length
      ? xs.reduce((a, b) => a + b, 0) / xs.length
      : leaf++ * 220;
    nodes.push({
      id: String(g.id),
      type: "agent",
      position: { x, y: level * 120 },
      data: {
        label: names(g.agent),
        scope:
          "#" +
          g.id +
          " · " +
          (g.active ? "active" : g.revoked ? "revoked" : "expired"),
        active: g.active,
        pulse: changed.includes(g.id),
        delay: level * 220,
      },
    });
    return x;
  }
  grants.filter((g) => !g.parent).forEach((g) => layout(g, 0));
  const edges = grants
    .filter((g) => g.parent)
    .map((g) => ({
      id: "e" + g.id,
      source: String(g.parent),
      target: String(g.id),
      animated: g.active,
      className: changed.includes(g.id) ? "lost-edge" : "",
      style: {
        stroke: g.active ? "#00FF66" : "#FFB4AB",
        opacity: g.active ? 1 : 0.65,
      },
    }));
  return (
    <div className="network">
      {nodes.length ? (
        <ReactFlow
          key={nodes.map((n) => n.id).join()}
          nodes={nodes}
          nodeTypes={nodeTypes}
          edges={edges}
          fitView
          minZoom={0.2}
          nodesDraggable={false}
          onNodeClick={(_, n) =>
            select(grants.find((g) => g.id === Number(n.id))!)
          }
        >
          <Background color="#2B3B2D" gap={22} />
          <Controls showInteractive={false} />
        </ReactFlow>
      ) : (
        <p>Issue a mission to see its authorization chain.</p>
      )}
    </div>
  );
}
