require("@nomicfoundation/hardhat-ethers");
const { subtask } = require("hardhat/config");
const {
  TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD,
} = require("hardhat/builtin-tasks/task-names");
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(
  async ({ solcVersion }) => ({
    compilerPath: require.resolve("solc/soljson.js"),
    isSolcJs: true,
    version: solcVersion,
    longVersion: require("solc").version(),
  }),
);
module.exports = {
  solidity: "0.8.24",
  networks: {
    hardhat: { initialDate: "2024-01-01T00:00:00Z" },
    localhost: {
      url: process.env.AGENT_RPC || "http://127.0.0.1:8545",
      chainId: 31337,
    },
  },
};
