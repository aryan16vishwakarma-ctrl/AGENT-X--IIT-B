// Local automining produces one transaction per block. Save signed public transactions.
const fs = require("node:fs");
const path = require("node:path");
const { JsonRpcProvider, Transaction, Signature, toBeHex } = require("ethers");
const provider = new JsonRpcProvider(
  process.env.AGENT_RPC || "http://127.0.0.1:8545",
);
const file = path.resolve("../runtime/journal.json");
function load() {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}
async function capture() {
  const rows = load();
  const tip = Number(await provider.send("eth_blockNumber", []));
  if (rows.length > tip) throw Error("Journal ahead of chain");
  if (rows.length === tip) return;
  for (let height = rows.length + 1; height <= tip; height++) {
    const b = await provider.send("eth_getBlockByNumber", [
      toBeHex(height),
      true,
    ]);
    if (b.transactions.length > 1) throw Error("Expected local automining");
    const tx = b.transactions[0];
    let raw = null,
      hash = null;
    if (tx) {
      hash = tx.hash;
      const type = Number(tx.type || 0);
      const t = Transaction.from({
        type,
        chainId: 31337,
        to: tx.to,
        nonce: Number(tx.nonce),
        gasLimit: tx.gas,
        value: tx.value,
        data: tx.input,
        ...(type < 2
          ? { gasPrice: tx.gasPrice }
          : {
              maxFeePerGas: tx.maxFeePerGas,
              maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
            }),
        ...(type ? { accessList: tx.accessList || [] } : {}),
        signature: Signature.from({ r: tx.r, s: tx.s, v: BigInt(tx.v) }),
      });
      if (t.hash !== hash) throw Error("Signed transaction hash mismatch");
      raw = t.serialized;
    }
    rows.push({ time: Number(b.timestamp), raw, hash, base: b.baseFeePerGas });
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(rows));
  fs.renameSync(file + ".tmp", file);
}
async function restore() {
  const rows = load();
  if (Number(await provider.send("eth_blockNumber", [])) !== 0)
    throw Error("Restore requires a fresh local node");
  for (const b of rows) {
    await provider.send("evm_setNextBlockTimestamp", [b.time]);
    if (b.base)
      await provider.send("hardhat_setNextBlockBaseFeePerGas", [b.base]);
    if (b.raw) {
      const hash = await provider.send("eth_sendRawTransaction", [b.raw]);
      if (hash !== b.hash) throw Error("Restore hash mismatch");
    } else await provider.send("evm_mine", []);
  }
}
(async () => {
  if ((await provider.getNetwork()).chainId !== 31337n)
    throw Error("Unexpected chain");
  if (process.argv[2] === "restore") await restore();
  else await capture();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => provider.destroy());
