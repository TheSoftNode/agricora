import { ethers } from "hardhat";

async function main() {
  console.log("🚀 Starting AGRICORA deployment to Somnia...\n");

  const [deployer] = await ethers.getSigners();
  console.log("📝 Deploying contracts with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "STT\n");

  console.log("📋 Deploying RiskRegistry...");
  const RiskRegistry = await ethers.getContractFactory("RiskRegistry");
  const riskRegistry = await RiskRegistry.deploy();
  await riskRegistry.waitForDeployment();
  const riskRegistryAddress = await riskRegistry.getAddress();
  console.log("✅ RiskRegistry deployed to:", riskRegistryAddress);

  console.log("\n📋 Deploying AgentFactory...");
  const AgentFactory = await ethers.getContractFactory("AgentFactory");
  const agentFactory = await AgentFactory.deploy(riskRegistryAddress);
  await agentFactory.waitForDeployment();
  const agentFactoryAddress = await agentFactory.getAddress();
  console.log("✅ AgentFactory deployed to:", agentFactoryAddress);

  console.log("\n📋 Deploying test agent for module deployment...");
  const testConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  const tx = await agentFactory.deployAgent(testConfig);
  const receipt = await tx.wait();

  const event = receipt?.logs.find(
    (log: any) => {
      try {
        const parsed = agentFactory.interface.parseLog({
          topics: log.topics as string[],
          data: log.data,
        });
        return parsed?.name === "AgentDeployed";
      } catch {
        return false;
      }
    }
  );

  let testAgentAddress: string;
  if (event) {
    const parsed = agentFactory.interface.parseLog({
      topics: event.topics as string[],
      data: event.data,
    });
    testAgentAddress = parsed?.args[1];
    console.log("✅ Test AgricoraAgent deployed to:", testAgentAddress);
  } else {
    throw new Error("Failed to get agent address from deployment event");
  }

  console.log("\n📋 Deploying LendingModule...");
  const LendingModule = await ethers.getContractFactory("LendingModule");
  const lendingModule = await LendingModule.deploy(testAgentAddress);
  await lendingModule.waitForDeployment();
  const lendingModuleAddress = await lendingModule.getAddress();
  console.log("✅ LendingModule deployed to:", lendingModuleAddress);

  console.log("\n📋 Deploying DexModule...");
  const DexModule = await ethers.getContractFactory("DexModule");
  const dexModule = await DexModule.deploy(testAgentAddress);
  await dexModule.waitForDeployment();
  const dexModuleAddress = await dexModule.getAddress();
  console.log("✅ DexModule deployed to:", dexModuleAddress);

  console.log("\n📋 Deploying LiquidityModule...");
  const LiquidityModule = await ethers.getContractFactory("LiquidityModule");
  const liquidityModule = await LiquidityModule.deploy(testAgentAddress);
  await liquidityModule.waitForDeployment();
  const liquidityModuleAddress = await liquidityModule.getAddress();
  console.log("✅ LiquidityModule deployed to:", liquidityModuleAddress);

  console.log("\n" + "=".repeat(70));
  console.log("🎉 DEPLOYMENT COMPLETE!");
  console.log("=".repeat(70));
  console.log("\n📄 Contract Addresses:");
  console.log("├─ RiskRegistry:     ", riskRegistryAddress);
  console.log("├─ AgentFactory:     ", agentFactoryAddress);
  console.log("├─ Test Agent:       ", testAgentAddress);
  console.log("├─ LendingModule:    ", lendingModuleAddress);
  console.log("├─ DexModule:        ", dexModuleAddress);
  console.log("└─ LiquidityModule:  ", liquidityModuleAddress);

  console.log("\n💾 Save these addresses to your .env file:");
  console.log(`RISK_REGISTRY_ADDRESS=${riskRegistryAddress}`);
  console.log(`AGENT_FACTORY_ADDRESS=${agentFactoryAddress}`);
  console.log(`LENDING_MODULE_ADDRESS=${lendingModuleAddress}`);
  console.log(`DEX_MODULE_ADDRESS=${dexModuleAddress}`);
  console.log(`LIQUIDITY_MODULE_ADDRESS=${liquidityModuleAddress}`);

  console.log("\n🔍 Verify contracts with:");
  console.log(`npx hardhat verify --network somnia_testnet ${riskRegistryAddress}`);
  console.log(`npx hardhat verify --network somnia_testnet ${agentFactoryAddress} ${riskRegistryAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
