const assert = require("node:assert/strict");
const { ethers, network } = require("hardhat");
describe("AgentRegistry", function () {
  let c, owner, other, a, b, end, key;
  beforeEach(async () => {
    [owner, other] = await ethers.getSigners();
    c = await ethers.deployContract("AgentRegistry");
    key = ethers.randomBytes(32);
    a = ethers.keccak256(key);
    end = (await ethers.provider.getBlock("latest")).timestamp + 1000;
    await c.registerAgent(a, key, end);
    const k = ethers.randomBytes(32);
    b = ethers.keccak256(k);
    await c.registerAgent(b, k, end);
  });
  it("binds keys to their registering wallet and rejects duplicates", async () => {
    assert.equal((await c.getAgent(a)).owner, owner.address);
    assert(await c.isAgentActive(a));
    await assert.rejects(c.registerAgent(a, key, end));
  });
  it("rejects unauthorized issue and identity revocation", async () => {
    await assert.rejects(c.connect(other).issueGrant(a, 1, 1, end, 1));
    await assert.rejects(c.connect(other).revokeAgent(a));
  });
  it("limits delegation depth, scope and expiry", async () => {
    await c.issueGrant(a, 1, 1, end - 2, 2);
    for (const args of [
      [2, 1, end - 3, 1],
      [1, 2, end - 3, 1],
      [1, 1, end, 1],
      [1, 1, end - 3, 2],
    ])
      await assert.rejects(c.delegateGrant(1, b, ...args));
    await c.delegateGrant(1, b, 1, 1, end - 3, 1);
    await c.delegateGrant(2, a, 1, 1, end - 4, 0);
    await assert.rejects(c.delegateGrant(3, b, 1, 1, end - 5, 0));
  });
  it("cascades revocation and preserves an independent grant", async () => {
    await c.issueGrant(a, 3, 7, end, 2);
    await c.delegateGrant(1, b, 1, 1, end, 1);
    await c.issueGrant(b, 1, 1, end, 0);
    await assert.rejects(c.connect(other).revokeGrant(1));
    await c.revokeGrant(1);
    assert.equal(await c.isGrantValid(2, 1, 1), false);
    assert(await c.isGrantValid(3, 1, 1));
  });
  it("checks identity revocation up the chain", async () => {
    await c.issueGrant(a, 1, 1, end, 1);
    await c.delegateGrant(1, b, 1, 1, end, 0);
    await c.revokeAgent(a);
    assert.equal(await c.isGrantValid(2, 1, 1), false);
  });
  it("rejects expired grants and unauthorized resource reads", async () => {
    await c.issueGrant(a, 1, 1, end - 20, 0);
    assert.equal(await c.isGrantValid(1, 1, 2), false);
    await network.provider.send("evm_setNextBlockTimestamp", [end]);
    await network.provider.send("evm_mine");
    assert.equal(await c.isGrantValid(1, 1, 1), false);
  });
});
