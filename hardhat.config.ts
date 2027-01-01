import fhevm from "@fhevm/hardhat-plugin-v3";
import { defineConfig } from "hardhat/config";
export default defineConfig({
  plugins: [fhevm],
  solidity: {
    version: "0.8.28",
    settings: { evmVersion: "cancun", optimizer: { enabled: true, runs: 200 } },
  },
});
