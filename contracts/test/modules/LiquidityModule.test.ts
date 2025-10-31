import { expect } from "chai";
import { ethers } from "hardhat";
import { LiquidityModule, AgricoraAgent, RiskRegistry, AgentFactory } from "../../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("LiquidityModule", function () {
  let liquidityModule: LiquidityModule;
  let agent: AgricoraAgent;
  let riskRegistry: RiskRegistry;
  let agentFactory: AgentFactory;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let mockPool: SignerWithAddress;

  const defaultConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  beforeEach(async function () {
    [owner, user1, mockPool] = await ethers.getSigners();

    const RiskRegistry = await ethers.getContractFactory("RiskRegistry");
    riskRegistry = await RiskRegistry.deploy();
    await riskRegistry.waitForDeployment();

    const AgentFactory = await ethers.getContractFactory("AgentFactory");
    agentFactory = await AgentFactory.deploy(await riskRegistry.getAddress());
    await agentFactory.waitForDeployment();

    const tx = await agentFactory.connect(owner).deployAgent(defaultConfig);
    const receipt = await tx.wait();

    const event = receipt?.logs.find((log: any) => {
      try {
        const parsed = agentFactory.interface.parseLog({
          topics: log.topics as string[],
          data: log.data,
        });
        return parsed?.name === "AgentDeployed";
      } catch {
        return false;
      }
    });

    const parsed = agentFactory.interface.parseLog({
      topics: event!.topics as string[],
      data: event!.data,
    });

    const agentAddress = parsed?.args[1];
    agent = await ethers.getContractAt("AgricoraAgent", agentAddress);

    const LiquidityModule = await ethers.getContractFactory("LiquidityModule");
    liquidityModule = await LiquidityModule.deploy(agentAddress);
    await liquidityModule.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the correct agent address", async function () {
      expect(await liquidityModule.agent()).to.equal(await agent.getAddress());
    });

    it("Should reject zero address for agent", async function () {
      const LiquidityModule = await ethers.getContractFactory("LiquidityModule");
      await expect(LiquidityModule.deploy(ethers.ZeroAddress)).to.be.revertedWith(
        "LiquidityModule: zero address"
      );
    });
  });

  describe("AddLiquidity Validation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should validate correct addLiquidity call", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.true;
    });

    it("Should reject addLiquidity with zero tokenA", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          ethers.ZeroAddress,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject addLiquidity with same tokens", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenA,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject addLiquidity with zero amountADesired", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          0,
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject addLiquidity with zero amountAMin", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          0,
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject addLiquidity with expired deadline", async function () {
      const deadline = Math.floor(Date.now() / 1000) - 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject addLiquidity with excessive slippage", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("90"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });
  });

  describe("RemoveLiquidity Validation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should validate correct removeLiquidity call", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("45"),
          ethers.parseEther("45"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.true;
    });

    it("Should reject removeLiquidity with zero tokenA", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          ethers.ZeroAddress,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("45"),
          ethers.parseEther("45"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject removeLiquidity with same tokens", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenA,
          ethers.parseEther("100"),
          ethers.parseEther("45"),
          ethers.parseEther("45"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject removeLiquidity with zero liquidity", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [tokenA, tokenB, 0, ethers.parseEther("45"), ethers.parseEther("45"), recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });

    it("Should reject removeLiquidity with expired deadline", async function () {
      const deadline = Math.floor(Date.now() / 1000) - 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("45"),
          ethers.parseEther("45"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });
  });

  describe("Stake Validation", function () {
    it("Should validate correct stake call", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("100")]
      );
      const calldata = ethers.concat([ethers.id("stake(uint256)").slice(0, 10), data]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.true;
    });

    it("Should reject stake with zero amount", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(["uint256"], [0]);
      const calldata = ethers.concat([ethers.id("stake(uint256)").slice(0, 10), data]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });
  });

  describe("Unstake Validation", function () {
    it("Should validate correct unstake call", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("50")]
      );
      const calldata = ethers.concat([ethers.id("unstake(uint256)").slice(0, 10), data]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.true;
    });

    it("Should reject unstake with zero amount", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(["uint256"], [0]);
      const calldata = ethers.concat([ethers.id("unstake(uint256)").slice(0, 10), data]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });
  });

  describe("ClaimRewards Validation", function () {
    it("Should validate correct claimRewards call", async function () {
      const calldata = ethers.id("claimRewards()").slice(0, 10);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.true;
    });
  });

  describe("General Validation", function () {
    it("Should reject zero target address", async function () {
      const calldata = ethers.id("claimRewards()").slice(0, 10);

      expect(await liquidityModule.validateExecution(ethers.ZeroAddress, calldata)).to.be.false;
    });

    it("Should reject data too short", async function () {
      const shortData = "0x12";
      expect(await liquidityModule.validateExecution(mockPool.address, shortData)).to.be.false;
    });

    it("Should reject unknown function selector", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("100")]
      );
      const calldata = ethers.concat([ethers.id("unknownFunction(uint256)").slice(0, 10), data]);

      expect(await liquidityModule.validateExecution(mockPool.address, calldata)).to.be.false;
    });
  });

  describe("Gas Estimation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should estimate gas for addLiquidity", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("100"),
          ethers.parseEther("95"),
          ethers.parseEther("95"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(250000);
    });

    it("Should estimate gas for removeLiquidity", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "address", "uint256", "uint256", "uint256", "address", "uint256"],
        [
          tokenA,
          tokenB,
          ethers.parseEther("100"),
          ethers.parseEther("45"),
          ethers.parseEther("45"),
          recipient,
          deadline,
        ]
      );
      const calldata = ethers.concat([
        ethers
          .id("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)")
          .slice(0, 10),
        data,
      ]);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(200000);
    });

    it("Should estimate gas for stake", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("100")]
      );
      const calldata = ethers.concat([ethers.id("stake(uint256)").slice(0, 10), data]);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(150000);
    });

    it("Should estimate gas for unstake", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("50")]
      );
      const calldata = ethers.concat([ethers.id("unstake(uint256)").slice(0, 10), data]);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(180000);
    });

    it("Should estimate gas for claimRewards", async function () {
      const calldata = ethers.id("claimRewards()").slice(0, 10);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(120000);
    });

    it("Should return zero for invalid call", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(["uint256"], [0]);
      const calldata = ethers.concat([ethers.id("stake(uint256)").slice(0, 10), data]);

      const gasEstimate = await liquidityModule.estimateGas(mockPool.address, calldata);
      expect(gasEstimate).to.equal(0);
    });
  });

  describe("Access Control", function () {
    it("Should only allow agent to execute", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256"],
        [ethers.parseEther("100")]
      );
      const calldata = ethers.concat([ethers.id("stake(uint256)").slice(0, 10), data]);

      await expect(
        liquidityModule.connect(user1).execute(mockPool.address, calldata)
      ).to.be.revertedWithCustomError(liquidityModule, "UnauthorizedCaller");
    });
  });

  describe("Interface Support", function () {
    it("Should support IModule interface", async function () {
      const executeSelector = ethers.id("execute(address,bytes)").slice(0, 10);
      const validateSelector = ethers.id("validateExecution(address,bytes)").slice(0, 10);
      const estimateSelector = ethers.id("estimateGas(address,bytes)").slice(0, 10);

      const interfaceId = ethers.toBeHex(
        BigInt(executeSelector) ^ BigInt(validateSelector) ^ BigInt(estimateSelector)
      );

      expect(await liquidityModule.supportsInterface(interfaceId)).to.be.true;
    });
  });
});
