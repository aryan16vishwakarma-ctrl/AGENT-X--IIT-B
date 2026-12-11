import React, { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Link, useLocation, useNavigate } from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { motion, MotionConfig } from "framer-motion";
import gsap from "gsap";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  CircuitBoard,
  Command,
  Database,
  FileCheck2,
  Fingerprint,
  GitFork,
  KeyRound,
  Layers,
  Menu,
  Network as NetworkIcon,
  Radio,
  ScanLine,
  Settings,
  Shield,
  Terminal,
  Waypoints,
  X,
} from "lucide-react";
import { keccak256 } from "ethers";
import Network from "./Network";
import ScenarioLab from "./ScenarioLab";
import Behavior from "./Behavior";
import Handshake from "./Handshake";
import MatrixRain from "./MatrixRain";
import {
  API,
  api,
  connect,
  register,
  transact,
  mission,
  download,
  date,
  shorten,
  type Item,
  type Page,
} from "./api";

const BlockchainCubes = lazy(() => import("./BlockchainCubes"));
import "./style.css";
import { Button } from "./components/ui/button";
import { usePreferences } from "./preferences";
const Core = lazy(() => import("./Core"));
const pages: Page[] = [
  "Command Center",
  "Agent Registry",
  "Digital Passport",
  "Mission Control",
  "Trust Network",
  "Immune System",
  "Security Arena",
  "Evidence and Audit",
  "Blockchain Explorer",
  "Settings",
];
const icons = [
  Command,
  Fingerprint,
  ScanLine,
  Layers,
  Waypoints,
  Shield,
  Terminal,
  FileCheck2,
  Box,
  Settings,
];
const slug = (p: string) => p.toLowerCase().replaceAll(" ", "-");
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
const decode = (mask: number, labels: string[]) =>
  labels.filter((_, i) => mask & (1 << i)).join(" + ");
class SceneBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="fallback">
        <Fingerprint size={118} />
      </div>
    ) : (
      this.props.children
    );
  }
}
function Scene({ reduce }: { reduce: boolean }) {
  const container = React.useRef<HTMLDivElement>(null);
  const [onscreen, setOnscreen] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setOnscreen(entry.isIntersecting),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  return (
    <div ref={container} className="scene">
      {!reduce && visible && onscreen ? (
        <SceneBoundary>
          <Suspense fallback={<Fingerprint size={90} />}>
            <Core />
          </Suspense>
        </SceneBoundary>
      ) : (
        <div className="fallback">
          <Fingerprint size={110} />
        </div>
      )}
    </div>
  );
}
function App() {
  const loc = useLocation(),
    go = useNavigate(),
    qc = useQueryClient();
  const path = loc.pathname.slice(1),
    page = pages.find((p) => slug(p) === path) || "Command Center";
  const [owner, setOwner] = useState(""),
    [busy, setBusy] = useState(""),
    [msg, setMsg] = useState(""),
    [menu, setMenu] = useState(false),
    [palette, setPalette] = useState(false);
  const [selected, setSelected] = useState(""),
    [grantId, setGrant] = useState(0),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [flip, setFlip] = useState(false),
    [inspect, setInspect] = useState<Item | null>(null);
  const { quality, setQuality, theme, setTheme } = usePreferences();
  const [clock, setClock] = useState(Date.now() / 1000),
    [stages, setStages] = useState<string[]>([]),
    [last, setLast] = useState<Item | null>(null);
  const [action, setAction] = useState("read"),
    [resource, setResource] = useState("project");
  const reduce =
    quality === "low" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    setMenu(false);
    setQuery("");
    setFilter("all");
    setInspect(null);
  }, [page]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
      if (e.key === "Escape") {
        setPalette(false);
        setInspect(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (reduce) return;
    const targets = document.querySelectorAll(
      ".metric, .panel, .reg, .features button",
    );
    if (!targets.length) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.32,
          stagger: 0.035,
          ease: "power2.out",
          clearProps: "transform",
        },
      );
    });
    return () => ctx.revert();
  }, [page, owner, reduce]);
  const chainQ = useQuery({
    queryKey: ["chain"],
    queryFn: () => api("blockchain/status"),
    refetchInterval: 8000,
  });
  const state = useQuery({
    queryKey: ["state", owner],
    enabled: !!owner,
    queryFn: async () => {
      const [agents, grants, records, reviews, metrics, events] =
        await Promise.all(
          [
            "agents",
            "missions",
            "audit",
            "security/reviews",
            "dashboard/metrics",
            "blockchain/events",
          ].map((p) => api(p)),
        );
      return { agents, grants, records, reviews, metrics, events };
    },
    refetchInterval: 10000,
  });
  useEffect(() => {
    if (!owner) return;
    const ws = new WebSocket(API.replace(/^http/, "ws") + "/ws/events");
    ws.onopen = () => ws.send(sessionStorage.getItem("session") || "");
    ws.onmessage = () => qc.invalidateQueries({ queryKey: ["state"] });
    return () => ws.close();
  }, [owner, qc]);
  const status = chainQ.data || {},
    data = state.data,
    agents: Item[] = data?.agents || [],
    grants: Item[] = data?.grants || [],
    records: Item[] = data?.records || [],
    reviews: Item[] = data?.reviews || [];
  const current = agents.find((a) => a.credential.id === selected) || agents[0];
  const g = grants.find((a) => a.id === grantId) || grants[0];
  const name = (id: string) =>
    agents.find((a) => a.credential.id === id)?.credential.name || shorten(id);
  async function run(label: string, fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(label);
    setMsg("");
    try {
      await fn();
      await qc.invalidateQueries();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const open = (p: Page) => go("/" + slug(p));
  const grantSelect = (
    <label>
      Mission grant
      <select value={g?.id || ""} onChange={(e) => setGrant(+e.target.value)}>
        {!grants.length && <option>No missions</option>}
        {grants.map((g) => (
          <option key={g.id} value={g.id}>
            #{g.id} · {name(g.agent)} · {g.active ? "active" : "inactive"}
          </option>
        ))}
      </select>
    </label>
  );
  async function send(mode: string) {
    if (!g) throw Error("Issue a mission first");
    const p = await api("challenge", {
      agent: g.agent,
      grant: g.id,
      action,
      resource,
    });
    setStages(["Identity received", "Challenge generated"]);
    const signed = await api("demo/sign", p);
    const packet = {
      payload: p,
      signature:
        mode === "Invalid signature" ? "00".repeat(64) : signed.signature,
    };
    const post = () => api("actions", packet);
    let r = await post();
    if (mode === "Replay signed request") r = await post();
    if (mode === "Frequency review") {
      for (let i = 0; i < 10 && r.body.decision === "allowed"; i++) {
        const next = await api("challenge", {
          agent: g.agent,
          grant: g.id,
          action,
          resource,
        });
        const s = await api("demo/sign", next);
        r = await api("actions", { payload: next, ...s });
      }
    }
    setStages(["Challenge generated", ...r.body.stages]);
    setLast(r);
  }
  async function revoke(gr: Item) {
    const before = grants.filter((i) => i.active).map((i) => i.id);
    const cmd = await api("missions/" + gr.id + "/revoke", {});
    const hash = await transact(status, cmd.method, cmd.args);
    const updated: Item[] = await api("missions");
    setMsg(
      updated.filter((i) => before.includes(i.id) && !i.active).length +
        " grants invalidated · " +
        hash,
    );
    setInspect(null);
  }
  const btn = (label: string, fn: () => Promise<unknown>, cls = "") => (
    <Button disabled={!!busy} className={cls} onClick={() => run(label, fn)}>
      {label}
    </Button>
  );
  const exportReceipt = (r: Item) => (
    <button
      onClick={() => download("receipt-" + r.body.requestId + ".json", r)}
    >
      Export JSON
    </button>
  );
  function activity(rows: Item[]) {
    return rows.length ? (
      rows.map((r) => (
        <button
          className="row"
          key={r.body.requestId}
          onClick={() => setInspect(r)}
        >
          <span className={"dot " + r.body.decision} />
          <div>
            <strong>{name(r.body.agent)}</strong>
            <small>
              {r.body.action} · {r.body.resource} ·{" "}
              {new Date(r.body.timestamp * 1000).toLocaleTimeString()}
            </small>
          </div>
          <span className={"pill " + r.body.decision}>{r.body.decision}</span>
          <ChevronRight size={16} />
        </button>
      ))
    ) : (
      <p className="empty">
        No decisions recorded. Send a signed request in the Security Arena.
      </p>
    );
  }
  const network = (
    <Network grants={grants} agents={agents} select={setInspect} />
  );
  const enter = (local: boolean) =>
    run("Connecting wallet", async () => {
      const a = await connect(local);
      setOwner(a);
    });
  const badge = (
    <span className={"chip " + (status.online ? "online" : "offline")}>
      <i />
      {status.online ? "Local chain online" : "Chain offline"}
    </span>
  );
  const header = (
    <header>
      <Link to="/" className="brand">
        <span className="brandicon">
          <Fingerprint />
        </span>
        AGENT <b>X</b>
      </Link>
      {badge}
    </header>
  );
  if (!path)
    return (
      <>
        <MatrixRain reduce={reduce} />
        <div className="crt-scanlines" aria-hidden="true" />
        <main className="landing">
          {header}
          <section className="hero">
            <div>
              <span className="eyebrow">AVENGERS Y / AGENT IDENTITY</span>
              <h1 className="hacker-glitch">
                Every intelligence
                <br />
                deserves an <em>identity.</em>
              </h1>
            <p>
              A decentralized trust and adaptive security layer for autonomous
              AI agents.
            </p>
            <button className="primary" onClick={() => open("Command Center")}>
              Launch Command Center <ArrowRight size={17} />
            </button>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("features")
                  ?.scrollIntoView({ behavior: reduce ? "instant" : "smooth" });
              }}
            >
              Explore features ↓
            </a>
          </div>
          <Scene reduce={reduce} />
        </section>
        <section id="features">
          <span className="eyebrow">Identity. Intelligence. Immunity.</span>
          <h2>From passport to proof</h2>
          <div className="features">
            {(
              [
                "Agent Registry",
                "Mission Control",
                "Security Arena",
                "Immune System",
                "Trust Network",
                "Evidence and Audit",
              ] as Page[]
            ).map((p, i) => (
              <button key={p} onClick={() => open(p)}>
                <strong>
                  {
                    [
                      "Issue a passport",
                      "Define a mission",
                      "Verify a handshake",
                      "Review a risk",
                      "Revoke a chain",
                      "Inspect the evidence",
                    ][i]
                  }
                </strong>
                <small>
                  {
                    [
                      "Wallet ownership and an Ed25519 identity",
                      "Time-limited document permissions",
                      "Single-use, signed access requests",
                      "Local behavioural anomaly detection",
                      "Bounded parent and child grants",
                      "Gateway-signed decision receipts",
                    ][i]
                  }
                </small>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </div>
          <footer>
            Solidity · Hardhat · FastAPI · SQLite · Isolation Forest · React
          </footer>
        </section>
      </main>
      </>
    );
  const titles: Record<Page, string> = {
    "Command Center": "Identity operations",
    "Agent Registry": "Agent registry",
    "Digital Passport": "Digital passport",
    "Mission Control": "Mission control",
    "Trust Network": "Trust network",
    "Immune System": "Immune system",
    "Security Arena": "Security arena",
    "Evidence and Audit": "Evidence and audit",
    "Blockchain Explorer": "Blockchain explorer",
    Settings: "System settings",
  };
  const chart = Array.from({ length: 12 }, (_, i) => {
    const end = Math.floor(clock / 300) * 300 + (i - 10) * 300;
    return {
      time: new Date((end - 300) * 1000).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      requests: records.filter(
        (r) => r.body.timestamp >= end - 300 && r.body.timestamp < end,
      ).length,
    };
  });
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <MatrixRain reduce={reduce} />
      <div className="crt-scanlines" aria-hidden="true" />
      <div className={"shell " + theme}>
        <aside className={menu ? "show" : ""}>
          <Link to="/" className="brand">
            <span className="brandicon">
              <Fingerprint />
            </span>
            AGENT <b>X</b>
          </Link>
          <p className="eyebrow">WORKSPACE</p>
          <div className="workspace">
            <div className="workspaceIcon">
              <CircuitBoard />
            </div>
            <div>
              <strong>Agent X Labs</strong>
              <small>Development environment</small>
            </div>
          </div>
          <p className="eyebrow">OPERATIONS</p>
          <nav>
            {pages.map((p, i) => {
              const Icon = icons[i];
              return (
                <Link
                  key={p}
                  className={page === p ? "selected" : ""}
                  to={"/" + slug(p)}
                >
                  <Icon size={17} />
                  {p}
                </Link>
              );
            })}
          </nav>
          <div className="sidefoot">
            <span className="dot allowed" /> Team Avengers Y
          </div>
        </aside>
        <main className="desk">
          <div className="top">
            <button
              className="icon mobile"
              aria-label="Navigation"
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </button>
            <span>
              Workspace <ChevronRight size={13} /> <strong>{page}</strong>
            </span>
            <div>
              {badge}
              <button
                className="icon"
                aria-label="Command palette"
                onClick={() => setPalette(true)}
              >
                <Command size={17} />
              </button>
            </div>
          </div>
          <motion.section
            key={page}
            initial={{ opacity: 0.35, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="content"
          >
            <div className="eyebrow">
              <span className="marker" /> AGENT X / OPERATIONS
            </div>
            <h1 className="hacker-glitch">{titles[page]}</h1>
            {busy && (
              <div role="status" className="notice">
                {busy}…
              </div>
            )}
            {msg && (
              <div role="status" className="notice">
                {msg}
                <button aria-label="Dismiss" onClick={() => setMsg("")}>
                  <X size={14} />
                </button>
              </div>
            )}
            {!owner ? (
              <section className="panel login">
                <KeyRound size={32} />
                <h2>Connect your operator wallet</h2>
                <p>
                  Sign a fresh challenge to access Agent X Labs. The local demo
                  wallet uses the first Hardhat development account.
                </p>
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={() => enter(true)}
                >
                  Use local demo wallet <ArrowRight size={16} />
                </button>
                <button disabled={!!busy} onClick={() => enter(false)}>
                  Connect MetaMask
                </button>
              </section>
            ) : state.isError ? (
              <section className="panel">
                <p>{state.error.message}</p>
                <button onClick={() => state.refetch()}>
                  Retry connection
                </button>
                <button onClick={() => enter(true)}>
                  Reconnect demo wallet
                </button>
              </section>
            ) : !data ? (
              <section className="panel" role="status">
                Reading local registry and evidence…
              </section>
            ) : (
              <>
                {page === "Command Center" && (
                  <>
                    <p className="intro">
                      Monitor agent identities, delegated authority and security
                      decisions.
                    </p>
                    <div className="metricgrid">
                      {Object.entries(
                        data.metrics as Record<string, number>,
                      ).map(([k, v], i) => {
                        const I = [
                          Fingerprint,
                          Shield,
                          Layers,
                          GitFork,
                          Activity,
                          ScanLine,
                        ][i];
                        return (
                          <div className="metric" key={k}>
                            <I size={18} />
                            <strong>{v}</strong>
                            <small>
                              {
                                {
                                  registered: "Registered agents",
                                  verified: "Verified passports",
                                  active: "Active missions",
                                  revoked: "Revoked grants",
                                  pending: "Pending reviews",
                                  blocked: "Blocked requests",
                                }[k]
                              }
                            </small>
                          </div>
                        );
                      })}
                    </div>
                    <div className="split">
                      <section className="panel">
                        <div className="panelhead">
                          <h2>
                            <Waypoints />
                            Live trust network
                          </h2>
                          <button
                            onClick={() => open("Trust Network")}
                            aria-label="Open trust network"
                          >
                            <ArrowUpRight size={17} />
                          </button>
                        </div>
                        {network}
                      </section>
                      <section className="panel">
                        <h2>
                          <Activity />
                          Request activity
                        </h2>
                        <small>Past hour · five-minute intervals</small>
                        <ResponsiveContainer width="100%" height={205}>
                          <AreaChart data={chart}>
                            <XAxis
                              dataKey="time"
                              minTickGap={38}
                              stroke="#849581"
                              fontSize={11}
                            />
                            <YAxis
                              allowDecimals={false}
                              width={26}
                              stroke="#849581"
                            />
                            <Tooltip contentStyle={{ background: "#121A14", borderColor: "#2B3B2D", color: "#DDE5DC" }} />
                            <Area
                              dataKey="requests"
                              stroke="#00FF66"
                              fill="rgba(0, 255, 102, 0.16)"
                              type="monotone"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </section>
                    </div>
                    <section className="panel">
                      <h2>
                        <Radio />
                        Recent decisions
                      </h2>
                      {activity(records.slice(0, 5))}
                    </section>
                  </>
                )}
                {page === "Agent Registry" && (
                  <>
                    <form
                      className="panel form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        run("Registering identity", async () => {
                          const a = await register(
                            status,
                            String(f.get("name")),
                            String(f.get("purpose")),
                          );
                          setSelected(a.id);
                          open("Digital Passport");
                        });
                      }}
                    >
                      <h2>Register an agent</h2>
                      <label>
                        Agent name
                        <input
                          name="name"
                          required
                          maxLength={48}
                          placeholder="Document Assistant"
                        />
                      </label>
                      <label>
                        Purpose
                        <input
                          name="purpose"
                          required
                          maxLength={120}
                          placeholder="Read assigned project reports"
                        />
                      </label>
                      <button disabled={!!busy} className="primary">
                        Issue passport
                      </button>
                    </form>
                    <input
                      aria-label="Search agents"
                      placeholder="Search name or DID"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    <div className="cards">
                      {agents
                        .filter((a) =>
                          (a.credential.name + a.credential.id)
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                        )
                        .map((a) => (
                          <button
                            className="panel reg"
                            key={a.credential.id}
                            onClick={() => {
                              setSelected(a.credential.id);
                              setFlip(false);
                              open("Digital Passport");
                            }}
                          >
                            <Fingerprint />
                            <strong>{a.credential.name}</strong>
                            <small>{a.credential.purpose}</small>
                            <code>{shorten(a.credential.id)}</code>
                            <span className="chip">
                              {a.verified ? "Verified" : "Inactive"}
                            </span>
                          </button>
                        ))}
                    </div>
                  </>
                )}
                {page === "Digital Passport" &&
                  (current ? (
                    <>
                      <label>
                        Agent
                        <select
                          value={current.credential.id}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          {agents.map((a) => (
                            <option
                              key={a.credential.id}
                              value={a.credential.id}
                            >
                              {a.credential.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div
                        className="passport panel passport-3d"
                        onMouseMove={(e) => {
                          if (reduce) return;
                          const r = e.currentTarget.getBoundingClientRect();
                          const x = (e.clientX - r.left) / r.width - 0.5;
                          const y = (e.clientY - r.top) / r.height - 0.5;
                          e.currentTarget.style.transform = `perspective(1100px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform =
                            "perspective(1100px) rotateY(0deg) rotateX(0deg)";
                        }}
                      >
                        <div className="holo-scan-line pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-[#00FF66]/70 z-20" aria-hidden="true" />
                        <div>
                          <span className="eyebrow">
                            AGENT X LABS / IDENTITY CREDENTIAL
                          </span>
                          <h2>{current.credential.name}</h2>
                          <p>{current.credential.purpose}</p>
                          <div className="actions" style={{ margin: "10px 0" }}>
                            <span className="chip">
                              <i />
                              {current.verified
                                ? "Verified passport"
                                : "Inactive passport"}
                            </span>
                            <span className="chip terminal-cursor">
                              ED25519 SIGNATURE VALID
                            </span>
                          </div>
                          <p>
                            <code>{shorten(current.credential.id)}</code>
                          </p>
                          <small>
                            {
                              grants.filter(
                                (g) =>
                                  g.agent === current.credential.id && g.active,
                              ).length
                            }{" "}
                            active missions · Expires{" "}
                            {date(current.credential.expiry)}
                          </small>
                        </div>
                        <div className="holo-orb-frame">
                          {flip ? (
                            <QRCodeSVG
                              value={current.credential.id}
                              size={140}
                              marginSize={2}
                            />
                          ) : (
                            <Scene reduce={reduce} />
                          )}
                        </div>
                      </div>
                      <div className="actions">
                        <button onClick={() => setFlip(!flip)}>
                          {flip ? "Show avatar" : "Inspect public metadata"}
                        </button>
                        {btn("Verify passport", async () =>
                          setMsg(
                            (
                              await api(
                                "agents/" + current.credential.id + "/verify",
                                current,
                              )
                            ).valid
                              ? "Owner proof and registry verified"
                              : "Verification failed",
                          ),
                        )}
                        <button
                          onClick={() =>
                            download("agent-passport.json", current)
                          }
                        >
                          Export passport
                        </button>
                        {btn(
                          "Revoke identity",
                          async () => {
                            if (
                              confirm(
                                "Revoke this identity on your local registry?",
                              )
                            )
                              setMsg(
                                await transact(status, "revokeAgent", [
                                  keccak256(
                                    "0x" + current.credential.publicKey,
                                  ),
                                ]),
                              );
                          },
                          "danger",
                        )}
                      </div>
                      {flip && <pre>{JSON.stringify(current, null, 2)}</pre>}
                      <section className="panel" style={{ marginTop: 12 }}>
                        <div className="panelhead" style={{ marginBottom: 6 }}>
                          <span className="eyebrow" style={{ color: "#00FF66" }}>
                            CRYPTOGRAPHIC PROOF TELEMETRY
                          </span>
                          <span className="eyebrow" style={{ color: "#6BFF83" }}>
                            BLOCK #{status.block ?? "—"} ANCHORED
                          </span>
                        </div>
                        <code>
                          alg: EdDSA (Ed25519) · issuer:{" "}
                          {shorten(current.credential.issuer)} · status:{" "}
                          {current.verified ? "ACTIVE" : "REVOKED"}
                        </code>
                      </section>
                    </>
                  ) : (
                    <p>Register an agent to inspect its passport.</p>
                  ))}
                {page === "Mission Control" && (
                  <>
                    <form
                      className="panel form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        run("Confirming mission", async () => {
                          const parent = grants.find(
                            (g) => g.id === Number(f.get("parent")),
                          );
                          const expiry = Math.min(
                            Math.floor(clock) + 60 * Number(f.get("minutes")),
                            parent?.expiry || Infinity,
                          );
                          setMsg(
                            "Confirmed " +
                              (await mission(
                                status,
                                String(f.get("agent")),
                                Number(f.get("actions")),
                                Number(f.get("resources")),
                                expiry,
                                Number(f.get("depth")),
                                parent?.id,
                              )),
                          );
                        });
                      }}
                    >
                      <h2>Issue a mission</h2>
                      <label>
                        Agent
                        <select name="agent" required>
                          {agents
                            .filter((a) => a.verified)
                            .map((a) => (
                              <option
                                key={a.credential.id}
                                value={a.credential.id}
                              >
                                {a.credential.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Parent
                        <select name="parent">
                          <option value="0">Independent grant</option>
                          {grants
                            .filter((g) => g.active && g.remaining > 0)
                            .map((g) => (
                              <option key={g.id} value={g.id}>
                                #{g.id} {name(g.agent)}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Action
                        <select name="actions">
                          <option value="1">Read</option>
                          <option value="2">Acknowledge</option>
                          <option value="3">Both actions</option>
                        </select>
                      </label>
                      <label>
                        Document
                        <select name="resources">
                          {[1, 2, 4, 7].map((v) => (
                            <option key={v} value={v}>
                              {decode(v, [
                                "Project report",
                                "Budget",
                                "Policy",
                              ])}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Minutes
                        <input
                          type="number"
                          name="minutes"
                          min="1"
                          max="1440"
                          defaultValue="10"
                          required
                        />
                      </label>
                      <label>
                        Remaining depth
                        <select name="depth">
                          {[0, 1, 2].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="primary"
                        disabled={!!busy || !agents.length}
                      >
                        Confirm mission
                      </button>
                    </form>
                    <section className="panel">
                      <h2>Mission history</h2>
                      {grants.map((g) => (
                        <button
                          className="row"
                          key={g.id}
                          onClick={() => setInspect(g)}
                        >
                          <Layers />
                          <div>
                            <strong>
                              #{g.id} · {name(g.agent)}
                            </strong>
                            <small>
                              {decode(g.actions, ["Read", "Acknowledge"])} ·{" "}
                              {decode(g.resources, [
                                "Project",
                                "Budget",
                                "Policy",
                              ])}
                            </small>
                          </div>
                          <span className="chip">
                            {g.active
                              ? Math.max(0, Math.ceil(g.expiry - clock)) +
                                "s remaining"
                              : "Inactive"}
                          </span>
                        </button>
                      ))}
                    </section>
                  </>
                )}
                {page === "Trust Network" && (
                  <section className="panel">
                    <h2>
                      <NetworkIcon />
                      Delegated authority
                    </h2>
                    <small>
                      Select a grant to inspect its ancestry, scope and expiry.
                    </small>
                    {network}
                  </section>
                )}
                {page === "Security Arena" && (
                  <>
                    <section className="panel">
                      <h2>
                        <ScanLine />
                        Signed document request
                      </h2>
                      <div className="form">
                        {grantSelect}
                        <label>
                          Action
                          <select
                            value={action}
                            onChange={(e) => setAction(e.target.value)}
                          >
                            <option>read</option>
                            <option>acknowledge</option>
                          </select>
                        </label>
                        <label>
                          Document
                          <select
                            value={resource}
                            onChange={(e) => setResource(e.target.value)}
                          >
                            {["project", "budget", "policy"].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <div className="actions">
                        {[
                          "Send signed request",
                          "Invalid signature",
                          "Replay signed request",
                          "Frequency review",
                        ].map((m) => (
                          <React.Fragment key={m}>
                            {btn(
                              m,
                              () => send(m),
                              m === "Send signed request" ? "primary" : "",
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </section>
                    <section className="panel">
                      <h2>
                        <Radio />
                        Handshake trace
                      </h2>
                      <Handshake stages={stages} />
                      {stages.length ? (
                        stages.map((s, i) => (
                          <p className="stage" key={i}>
                            <Check size={15} />
                            {s}
                          </p>
                        ))
                      ) : (
                        <p>Send a request to trace its verification stages.</p>
                      )}
                      {last && (
                        <>
                          <strong>{last.body.reason}</strong>
                          <p>{last.body.outcome}</p>
                          <button onClick={() => setInspect(last)}>
                            Inspect signed receipt
                          </button>
                        </>
                      )}
                    </section>
                    <ScenarioLab
                      status={status}
                      grants={grants}
                      active={g}
                      refresh={() => qc.invalidateQueries()}
                      show={setLast}
                    />
                  </>
                )}
                {page === "Immune System" && (
                  <>
                    <Behavior records={records} />
                    <section className="panel">
                      <h2>
                        <Shield />
                        Owner review queue
                      </h2>
                      {reviews.length ? (
                        reviews.map((r) => (
                          <div className="review" key={r.body.requestId}>
                            <strong>
                              {name(r.body.agent)} · {r.body.resource}
                            </strong>
                            <p>{r.body.risk.recommendation}</p>
                            <small>
                              {r.body.risk.requests60s} requests/min ·{" "}
                              {r.body.risk.recentDenials} denials ·{" "}
                              {r.body.risk.resourceChanges} resource changes ·
                              anomaly score {r.body.risk.scoreBps / 10000}
                            </small>
                            <div className="actions">
                              {[true, false].map((y) => (
                                <React.Fragment key={String(y)}>
                                  {btn(
                                    y ? "Approve once" : "Decline",
                                    async () =>
                                      setInspect(
                                        await api(
                                          "security/reviews/" +
                                            r.body.requestId +
                                            "/decision",
                                          { approve: y },
                                        ),
                                      ),
                                  )}
                                </React.Fragment>
                              ))}
                              <button
                                onClick={() =>
                                  setInspect(
                                    grants.find((g) => g.id === r.body.grant) ||
                                      null,
                                  )
                                }
                              >
                                Inspect grant restrictions
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p>No requests awaiting review.</p>
                      )}
                    </section>
                    <section className="panel">
                      <h2>Anomaly history</h2>
                      {activity(
                        records.filter(
                          (r) => r.body.risk.category === "review",
                        ),
                      )}
                    </section>
                  </>
                )}
                {page === "Evidence and Audit" && (
                  <section className="panel">
                    <h2>
                      <FileCheck2 />
                      Signed decision ledger
                    </h2>
                    <div className="form">
                      <label>
                        Search
                        <input
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Agent, request ID, resource"
                        />
                      </label>
                      <label>
                        Decision
                        <select
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        >
                          {["all", "allowed", "denied", "held"].map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {activity(
                      records.filter(
                        (r) =>
                          (filter === "all" || r.body.decision === filter) &&
                          (
                            name(r.body.agent) +
                            r.body.requestId +
                            r.body.resource
                          )
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                      ),
                    )}
                  </section>
                )}
                {page === "Blockchain Explorer" && (
                  <section className="panel">
                    <h2>
                      <Database />
                      Local registry
                    </h2>
                    <p>
                      Chain {status.chainId} · block {status.block}
                    </p>
                    <code>{status.address}</code>
                    {!reduce && (
                      <Suspense fallback={null}>
                        <BlockchainCubes
                          events={data.events}
                          onSelect={setInspect}
                        />
                      </Suspense>
                    )}
                    <h3>Confirmed transactions</h3>
                    {data.events.map((e: Item) => (
                      <div className="row" key={e.tx + e.index}>
                        <Box />
                        <div>
                          <strong>
                            {e.event} · block {e.block}
                          </strong>
                          <code>{e.tx}</code>
                        </div>
                      </div>
                    ))}
                  </section>
                )}
                {page === "Settings" && (
                  <section className="panel">
                    <h2>Operator preferences</h2>
                    <div className="form">
                      <label>
                        Theme
                        <select
                          value={theme}
                          onChange={(e) => {
                            setTheme(e.target.value);
                          }}
                        >
                          <option value="midnight">Midnight</option>
                          <option value="slate">Slate</option>
                        </select>
                      </label>
                      <label>
                        Graphics
                        <select
                          value={quality}
                          onChange={(e) => {
                            setQuality(e.target.value);
                          }}
                        >
                          <option value="auto">Adaptive 3D</option>
                          <option value="low">Reduced motion / 2D</option>
                        </select>
                      </label>
                    </div>
                    <p>
                      Connected owner <code>{owner}</code>
                    </p>
                    {btn("Run diagnostics", async () =>
                      setInspect(await api("health")),
                    )}
                    <h3>Reset local demonstration</h3>
                    <p>
                      Archive this deployment and its evidence, then start a
                      fresh Agent X Labs instance.
                    </p>
                    {btn(
                      "Reset demo environment",
                      async () => {
                        if (
                          !confirm(
                            "Archive this entire local demo and create a new registry with five fresh passports?",
                          )
                        )
                          return;
                        const r = await api("demo/reset", {
                          instance: status.instance,
                        });
                        sessionStorage.removeItem("session");
                        setOwner("");
                        qc.clear();
                        setMsg(r.message);
                      },
                      "danger",
                    )}
                  </section>
                )}
              </>
            )}
          </motion.section>
        </main>
        {palette && (
          <div className="overlay">
            <section className="modal">
              <button
                className="close"
                onClick={() => setPalette(false)}
                aria-label="Close"
              >
                <X />
              </button>
              <h2>Go to workspace</h2>
              {pages.map((p) => (
                <button
                  key={p}
                  className="row"
                  onClick={() => {
                    open(p);
                    setPalette(false);
                  }}
                >
                  {p}
                  <ChevronRight size={15} />
                </button>
              ))}
            </section>
          </div>
        )}
        {inspect && (
          <div className="overlay">
            <section className="modal">
              <button
                className="close"
                onClick={() => setInspect(null)}
                aria-label="Close inspector"
              >
                <X />
              </button>
              <h2>
                {inspect.body
                  ? "Decision receipt"
                  : inspect.agent
                    ? "Mission #" + inspect.id
                    : "System diagnostics"}
              </h2>
              {inspect.body ? (
                <>
                  <p>
                    {inspect.body.reason} · {inspect.body.outcome}
                  </p>
                  <div className="actions">
                    {btn("Verify integrity", async () =>
                      setMsg(
                        (await api("audit/verify", inspect)).valid
                          ? "Receipt signature verified"
                          : "Invalid receipt",
                      ),
                    )}
                    {btn("Check modified copy", async () => {
                      const altered = structuredClone(inspect);
                      altered.body.outcome += " [edited]";
                      const valid = (await api("audit/verify", altered)).valid;
                      setMsg(
                        valid
                          ? "Unexpected valid result"
                          : "Modified copy rejected",
                      );
                    })}
                    {exportReceipt(inspect)}
                  </div>
                </>
              ) : inspect.agent ? (
                <>
                  <p>
                    {name(inspect.agent)} ·{" "}
                    {inspect.active ? "Active" : "Inactive"} ·{" "}
                    {inspect.parent
                      ? "Parent #" + inspect.parent
                      : "Independent"}
                  </p>
                  <p>
                    {decode(inspect.actions, ["Read", "Acknowledge"])} ·{" "}
                    {decode(inspect.resources, ["Project", "Budget", "Policy"])}{" "}
                    · expires {date(inspect.expiry)}
                  </p>
                  {inspect.active &&
                    btn(
                      "Revoke this grant",
                      async () => {
                        if (
                          confirm(
                            "Revoke this grant and invalidate dependent permissions?",
                          )
                        )
                          await revoke(inspect);
                      },
                      "danger",
                    )}
                </>
              ) : null}
              {msg && <p role="status">{msg}</p>}
              <pre>{JSON.stringify(inspect, null, 2)}</pre>
            </section>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <HashRouter>
      <App />
    </HashRouter>
  </QueryClientProvider>,
);
