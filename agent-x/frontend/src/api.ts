import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  keccak256,
  type Eip1193Provider,
  type JsonRpcSigner,
  type InterfaceAbi,
} from "ethers";
export const API = import.meta.env.VITE_API || "http://127.0.0.1:8000";
const RPC = import.meta.env.VITE_RPC || "http://127.0.0.1:8545";
export type Item = Record<string, any>;
export type Page =
  | "Command Center"
  | "Agent Registry"
  | "Digital Passport"
  | "Mission Control"
  | "Trust Network"
  | "Immune System"
  | "Security Arena"
  | "Evidence and Audit"
  | "Blockchain Explorer"
  | "Settings";
export const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
};
export async function api(path: string, data?: unknown) {
  const token = sessionStorage.getItem("session");
  const r = await fetch(API + "/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!r.ok) {
    const msg = await r.json().catch(() => ({ detail: r.statusText }));
    throw Error(
      typeof msg.detail === "string" ? msg.detail : JSON.stringify(msg.detail),
    );
  }
  return r.json();
}
let wallet: JsonRpcSigner | undefined;
export async function connect(local: boolean) {
  let provider;
  if (local) {
    if (!["localhost", "127.0.0.1"].includes(new URL(RPC).hostname))
      throw Error("Local demo requires a loopback RPC");
    provider = new JsonRpcProvider(RPC);
  } else {
    const injected = (window as unknown as { ethereum?: Eip1193Provider })
      .ethereum;
    if (!injected) throw Error("Install MetaMask or use the local demo wallet");
    provider = new BrowserProvider(injected);
    await provider.send("eth_requestAccounts", []);
  }
  if ((await provider.getNetwork()).chainId !== 31337n)
    throw Error("Select local chain 31337");
  provider.pollingInterval = 250;
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  const c = await api("auth/challenge", { address });
  const session = await api("auth/verify", {
    nonce: c.nonce,
    signature: await signer.signMessage(c.message),
  });
  wallet = signer;
  sessionStorage.setItem("session", session.token);
  return address;
}
export async function transact(status: Item, method: string, args: unknown[]) {
  if (!wallet || (await wallet.provider.getNetwork()).chainId !== 31337n)
    throw Error("Reconnect the local wallet");
  const c = new Contract(status.address, status.abi as InterfaceAbi, wallet);
  const result = await c[method](...args);
  const receipt = await result.wait();
  if (receipt.status !== 1) throw Error("Transaction reverted");
  return receipt.hash as string;
}
export async function register(status: Item, name: string, purpose: string) {
  if (!wallet) throw Error("Reconnect wallet");
  const c = await api("agents", { name, purpose, kind: "Document agent" });
  const proof = await wallet.signMessage(canonical(c));
  const key = "0x" + c.publicKey;
  const hash = await transact(status, "registerAgent", [
    keccak256(key),
    key,
    c.expiry,
  ]);
  await api("agents/" + c.id + "/confirm", { signature: proof, tx: hash });
  return c;
}
export async function mission(
  status: Item,
  agent: string,
  actions: number,
  resources: number,
  expiry: number,
  depth: number,
  parent = 0,
) {
  const request = await api(
    parent ? "missions/" + parent + "/delegate" : "missions",
    { agent, actions, resources, expiry, depth },
  );
  return transact(status, request.method, request.args);
}
export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const shorten = (s: string) =>
  s.length > 22 ? s.slice(0, 12) + "…" + s.slice(-6) : s;
export const date = (t: number) => new Date(t * 1000).toLocaleString();
