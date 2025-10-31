import { run } from "hardhat";

async function main() {
  const RISK_REGISTRY_ADDRESS = process.env.RISK_REGISTRY_ADDRESS;
  const AGENT_FACTORY_ADDRESS = process.env.AGENT_FACTORY_ADDRESS;

  if (!RISK_REGISTRY_ADDRESS || !AGENT_FACTORY_ADDRESS) {
    console.error("❌ Missing contract addresses in environment variables");
    console.error("Please set RISK_REGISTRY_ADDRESS and AGENT_FACTORY_ADDRESS");
    process.exit(1);
  }

  console.log("🔍 Verifying contracts on Somnia block explorer...\n");

  try {
    console.log("📋 Verifying RiskRegistry...");
    await run("verify:verify", {
      address: RISK_REGISTRY_ADDRESS,
      constructorArguments: [],
    });
    console.log("✅ RiskRegistry verified\n");
  } catch (error: any) {
    if (error.message.includes("Already Verified")) {
      console.log("✅ RiskRegistry already verified\n");
    } else {
      console.error("❌ Error verifying RiskRegistry:", error.message, "\n");
    }
  }

  try {
    console.log("📋 Verifying AgentFactory...");
    await run("verify:verify", {
      address: AGENT_FACTORY_ADDRESS,
      constructorArguments: [RISK_REGISTRY_ADDRESS],
    });
    console.log("✅ AgentFactory verified\n");
  } catch (error: any) {
    if (error.message.includes("Already Verified")) {
      console.log("✅ AgentFactory already verified\n");
    } else {
      console.error("❌ Error verifying AgentFactory:", error.message, "\n");
    }
  }

  console.log("🎉 Verification complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
