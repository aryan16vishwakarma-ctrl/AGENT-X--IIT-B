import { motion } from "framer-motion";
import { Fingerprint, ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";

export default function Handshake({ stages }: { stages: string[] }) {
  const state = stages.at(-1) || "ready";
  const GatewayIcon =
    state === "denied"
      ? ShieldOff
      : state === "held"
        ? ShieldAlert
        : ShieldCheck;

  return (
    <div
      className={"handshake " + state}
      aria-label={"Agent to gateway: " + state}
    >
      <motion.span
        animate={{ scale: state === "ready" ? 1 : [1, 1.08, 1] }}
        transition={{ duration: 0.4 }}
      >
        <Fingerprint />
        Agent
      </motion.span>
      <div className="channel">
        <i key={stages.join()} />
      </div>
      <motion.span
        animate={{ scale: state === "ready" ? 1 : [1, 1.08, 1] }}
        transition={{ duration: 0.4, delay: 0.25 }}
      >
        <GatewayIcon />
        Gateway
      </motion.span>
    </div>
  );
}
