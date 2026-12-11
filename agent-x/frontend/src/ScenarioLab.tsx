import { useState } from "react";
import { Activity, Timer, GitFork, FileLock2, Waypoints } from "lucide-react";
import { api, mission, transact, type Item } from "./api";

type Props = {
  status: Item;
  grants: Item[];
  active?: Item;
  refresh: () => Promise<unknown>;
  show: (r: Item) => void;
};
const resources = ["project", "budget", "policy"];
async function signedRead(agent: string, grant: number, resource: string) {
  const p = await api("challenge", { agent, grant, resource, action: "read" });
  const signed = await api("demo/sign", p);
  return api("actions", { payload: p, ...signed });
}
export default function ScenarioLab({
  status,
  grants,
  active,
  refresh,
  show,
}: Props) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function run(name: string, fn: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage(name);
    try {
      setMessage(await fn());
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const scoped = grants.find((g) => g.active && g.resources !== 7);
  const parent = grants.find(
    (g) => g.active && grants.some((c) => c.parent === g.id && c.active),
  );
  const independent = grants.find(
    (g) => g.active && g.parent === 0 && g.id !== parent?.id,
  );
  return (
    <section className="panel">
      <h2>
        <Activity />
        Policy scenarios
      </h2>
      <p>Run a controlled check against Agent X Labs documents.</p>
      <div className="scenario-grid">
        <button
          disabled={busy || !scoped}
          onClick={() =>
            run("Checking document scope", async () => {
              const id = resources.findIndex(
                (_, i) => !(scoped!.resources & (1 << i)),
              );
              const r = await signedRead(
                scoped!.agent,
                scoped!.id,
                resources[id],
              );
              show(r);
              return r.body.reason;
            })
          }
        >
          <FileLock2 />
          Outside document scope
        </button>
        <button
          disabled={busy || !active}
          onClick={() =>
            run("Issuing a short-lived mission…", async () => {
              const block = await api("blockchain/time");
              const expiry =
                Math.max(Math.floor(Date.now() / 1000), block.timestamp) + 7;
              const tx = await mission(status, active!.agent, 1, 1, expiry, 0);
              const g = ((await api("missions")) as Item[])
                .reverse()
                .find(
                  (g) =>
                    g.agent === active!.agent &&
                    g.expiry === expiry &&
                    g.parent === 0,
                );
              if (!g) throw Error("Confirmed mission unavailable");
              setMessage(
                "Mission #" + g.id + " confirmed. Waiting for expiry…",
              );
              await new Promise((resolve) =>
                setTimeout(
                  resolve,
                  Math.max(100, (expiry + 1) * 1000 - Date.now()),
                ),
              );
              const r = await signedRead(g.agent, g.id, "project");
              show(r);
              return r.body.reason + " · " + tx;
            })
          }
        >
          <Timer />
          Expired mission
        </button>
        <button
          disabled={busy || !parent}
          onClick={() =>
            run("Checking delegation depth", async () => {
              const result = await api("demo/depth-check", {
                grant: parent!.id,
              });
              return result.reason;
            })
          }
        >
          <GitFork />
          Excessive delegation
        </button>
        <button
          disabled={busy || !parent || !independent}
          onClick={() => {
            if (
              !confirm(
                "Revoke parent grant #" +
                  parent!.id +
                  " and test dependent and independent access?",
              )
            )
              return;
            run("Waiting for revocation confirmation", async () => {
              const child = grants.find(
                (g) => g.parent === parent!.id && g.active,
              )!;
              const hash = await transact(status, "revokeGrant", [parent!.id]);
              const probe = (g: Item) =>
                signedRead(
                  g.agent,
                  g.id,
                  resources.find((_, i) => !!(g.resources & (1 << i)))!,
                );
              const dependent = await probe(child),
                other = await probe(independent!);
              return (
                "Child #" +
                child.id +
                " " +
                dependent.body.decision +
                " · independent #" +
                independent!.id +
                " " +
                other.body.decision +
                " · " +
                hash
              );
            });
          }}
        >
          <Waypoints />
          Compromised parent
        </button>
      </div>
      {message && (
        <p className="result" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
