const fs = require("node:fs");
const hre = require("hardhat");
async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 31337n) throw Error("Local chain 31337 required");
  const registry = await hre.ethers.deployContract("AgentRegistry");
  await registry.waitForDeployment();
  const artifact = await hre.artifacts.readArtifact("AgentRegistry");
  fs.mkdirSync("deployments", { recursive: true });
  fs.writeFileSync(
    "deployments/local.json",
    JSON.stringify(
      {
        chainId: 31337,
        address: await registry.getAddress(),
        abi: artifact.abi,
        tx: registry.deploymentTransaction().hash,
        instance: require("crypto").randomUUID(),
      },
      null,
      2,
    ),
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
