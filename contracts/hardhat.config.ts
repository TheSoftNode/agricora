import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
    },
  },
  networks: {
    somnia_testnet: {
      url: process.env.SOMNIA_RPC_URL || "https://dream-rpc.somnia.network",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 50311,
    },
    somnia_mainnet: {
      url: process.env.SOMNIA_MAINNET_RPC || "https://rpc.somnia.network",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 50303,
    },
  },
  paths: {
    sources: "./src",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  etherscan: {
    apiKey: {
      somnia_testnet: process.env.SOMNIA_API_KEY || "no-api-key-needed",
    },
    customChains: [
      {
        network: "somnia_testnet",
        chainId: 50311,
        urls: {
          apiURL: "https://explorer-testnet.somnia.network/api",
          browserURL: "https://explorer-testnet.somnia.network",
        },
      },
    ],
  },
};

export default config;
