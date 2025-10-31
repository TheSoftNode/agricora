import { expect } from "chai";
import { ethers } from "hardhat";
import { DexModule, AgricoraAgent, RiskRegistry, AgentFactory } from "../../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("DexModule", function () {
  let dexModule: DexModule;
  let agent: AgricoraAgent;
  let riskRegistry: RiskRegistry;
  let agentFactory: AgentFactory;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let mockRouter: SignerWithAddress;

  const defaultConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  beforeEach(async function () {
    [owner, user1, mockRouter] = await ethers.getSigners();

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

    const DexModule = await ethers.getContractFactory("DexModule");
    dexModule = await DexModule.deploy(agentAddress);
    await dexModule.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the correct agent address", async function () {
      expect(await dexModule.agent()).to.equal(await agent.getAddress());
    });

    it("Should reject zero address for agent", async function () {
      const DexModule = await ethers.getContractFactory("DexModule");
      await expect(DexModule.deploy(ethers.ZeroAddress)).to.be.revertedWith(
        "DexModule: zero address"
      );
    });
  });

  describe("SwapExactTokensForTokens Validation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should validate correct swap call", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.true;
    });

    it("Should reject swap with zero amountIn", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [0, ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with zero amountOutMin", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), 0, path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with path length < 2", async function () {
      const path = [tokenA];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with path length > 4", async function () {
      const path = [tokenA, tokenB, tokenA, tokenB, tokenA];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with expired deadline", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) - 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with zero address in path", async function () {
      const path = [tokenA, ethers.ZeroAddress];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should validate multi-hop swap", async function () {
      const tokenC = "0x4567890123456789012345678901234567890123";
      const path = [tokenA, tokenB, tokenC];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("90"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.true;
    });
  });

  describe("SwapTokensForExactTokens Validation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should validate correct swap call", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("105"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapTokensForExactTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.true;
    });

    it("Should reject swap with zero amountOut", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [0, ethers.parseEther("105"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapTokensForExactTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with zero amountInMax", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), 0, path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapTokensForExactTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });

    it("Should reject swap with expired deadline", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) - 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("105"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapTokensForExactTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });
  });

  describe("General Validation", function () {
    it("Should reject zero target address", async function () {
      const tokenA = "0x1234567890123456789012345678901234567890";
      const tokenB = "0x2345678901234567890123456789012345678901";
      const recipient = "0x3456789012345678901234567890123456789012";
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(ethers.ZeroAddress, calldata)).to.be.false;
    });

    it("Should reject data too short", async function () {
      const shortData = "0x1234";
      expect(await dexModule.validateExecution(mockRouter.address, shortData)).to.be.false;
    });

    it("Should reject unknown function selector", async function () {
      const tokenA = "0x1234567890123456789012345678901234567890";
      const tokenB = "0x2345678901234567890123456789012345678901";
      const recipient = "0x3456789012345678901234567890123456789012";
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers.id("unknownFunction(uint256,uint256,address[],address,uint256)").slice(0, 10),
        data,
      ]);

      expect(await dexModule.validateExecution(mockRouter.address, calldata)).to.be.false;
    });
  });

  describe("Gas Estimation", function () {
    const tokenA = "0x1234567890123456789012345678901234567890";
    const tokenB = "0x2345678901234567890123456789012345678901";
    const recipient = "0x3456789012345678901234567890123456789012";

    it("Should estimate gas for 2-hop swap", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      const gasEstimate = await dexModule.estimateGas(mockRouter.address, calldata);
      expect(gasEstimate).to.equal(120000 + 2 * 30000);
    });

    it("Should estimate gas for 3-hop swap", async function () {
      const tokenC = "0x4567890123456789012345678901234567890123";
      const path = [tokenA, tokenB, tokenC];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("90"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      const gasEstimate = await dexModule.estimateGas(mockRouter.address, calldata);
      expect(gasEstimate).to.equal(120000 + 3 * 30000);
    });

    it("Should return zero for invalid call", async function () {
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [0, ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      const gasEstimate = await dexModule.estimateGas(mockRouter.address, calldata);
      expect(gasEstimate).to.equal(0);
    });
  });

  describe("Access Control", function () {
    it("Should only allow agent to execute", async function () {
      const tokenA = "0x1234567890123456789012345678901234567890";
      const tokenB = "0x2345678901234567890123456789012345678901";
      const recipient = "0x3456789012345678901234567890123456789012";
      const path = [tokenA, tokenB];
      const deadline = Math.floor(Date.now() / 1000) + 3600;

      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "address[]", "address", "uint256"],
        [ethers.parseEther("100"), ethers.parseEther("95"), path, recipient, deadline]
      );
      const calldata = ethers.concat([
        ethers
          .id("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)")
          .slice(0, 10),
        data,
      ]);

      await expect(
        dexModule.connect(user1).execute(mockRouter.address, calldata)
      ).to.be.revertedWithCustomError(dexModule, "UnauthorizedCaller");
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

      expect(await dexModule.supportsInterface(interfaceId)).to.be.true;
    });
  });
});
