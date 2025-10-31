import { expect } from "chai";
import { ethers } from "hardhat";
import { LendingModule, AgricoraAgent, RiskRegistry, AgentFactory } from "../../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("LendingModule", function () {
  let lendingModule: LendingModule;
  let agent: AgricoraAgent;
  let riskRegistry: RiskRegistry;
  let agentFactory: AgentFactory;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let mockProtocol: SignerWithAddress;

  const defaultConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  beforeEach(async function () {
    [owner, user1, mockProtocol] = await ethers.getSigners();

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

    const LendingModule = await ethers.getContractFactory("LendingModule");
    lendingModule = await LendingModule.deploy(agentAddress);
    await lendingModule.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the correct agent address", async function () {
      expect(await lendingModule.agent()).to.equal(await agent.getAddress());
    });

    it("Should reject zero address for agent", async function () {
      const LendingModule = await ethers.getContractFactory("LendingModule");
      await expect(LendingModule.deploy(ethers.ZeroAddress)).to.be.revertedWith(
        "LendingModule: zero address"
      );
    });
  });

  describe("Validation", function () {
    const mockAsset = "0x1234567890123456789012345678901234567890";
    const mockRecipient = "0x2345678901234567890123456789012345678901";

    describe("Supply", function () {
      it("Should validate correct supply call", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, ethers.parseEther("100"), mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("supply(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.true;
      });

      it("Should reject supply with zero amount", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, 0, mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("supply(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.false;
      });
    });

    describe("Withdraw", function () {
      it("Should validate correct withdraw call", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, ethers.parseEther("50"), mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("withdraw(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.true;
      });

      it("Should reject withdraw with zero amount", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, 0, mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("withdraw(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.false;
      });
    });

    describe("Borrow", function () {
      it("Should validate correct borrow call", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, ethers.parseEther("25"), mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("borrow(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.true;
      });

      it("Should reject borrow with zero amount", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, 0, mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("borrow(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.false;
      });
    });

    describe("Repay", function () {
      it("Should validate correct repay call", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, ethers.parseEther("25"), mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("repay(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.true;
      });

      it("Should reject repay with zero amount", async function () {
        const data = ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "uint256", "address"],
          [mockAsset, 0, mockRecipient]
        );
        const calldata = ethers.concat([
          ethers.id("repay(address,uint256,address)").slice(0, 10),
          data,
        ]);

        expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.false;
      });
    });

    it("Should reject zero target address", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("100"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("supply(address,uint256,address)").slice(0, 10),
        data,
      ]);

      expect(await lendingModule.validateExecution(ethers.ZeroAddress, calldata)).to.be.false;
    });

    it("Should reject data too short", async function () {
      const shortData = "0x1234";
      expect(await lendingModule.validateExecution(mockProtocol.address, shortData)).to.be.false;
    });

    it("Should reject unknown function selector", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("100"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("unknownFunction(address,uint256,address)").slice(0, 10),
        data,
      ]);

      expect(await lendingModule.validateExecution(mockProtocol.address, calldata)).to.be.false;
    });
  });

  describe("Gas Estimation", function () {
    const mockAsset = "0x1234567890123456789012345678901234567890";
    const mockRecipient = "0x2345678901234567890123456789012345678901";

    it("Should estimate gas for supply", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("100"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("supply(address,uint256,address)").slice(0, 10),
        data,
      ]);

      const gasEstimate = await lendingModule.estimateGas(mockProtocol.address, calldata);
      expect(gasEstimate).to.equal(150000);
    });

    it("Should estimate gas for withdraw", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("50"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("withdraw(address,uint256,address)").slice(0, 10),
        data,
      ]);

      const gasEstimate = await lendingModule.estimateGas(mockProtocol.address, calldata);
      expect(gasEstimate).to.equal(120000);
    });

    it("Should estimate gas for borrow", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("25"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("borrow(address,uint256,address)").slice(0, 10),
        data,
      ]);

      const gasEstimate = await lendingModule.estimateGas(mockProtocol.address, calldata);
      expect(gasEstimate).to.equal(180000);
    });

    it("Should estimate gas for repay", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, ethers.parseEther("25"), mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("repay(address,uint256,address)").slice(0, 10),
        data,
      ]);

      const gasEstimate = await lendingModule.estimateGas(mockProtocol.address, calldata);
      expect(gasEstimate).to.equal(130000);
    });

    it("Should return zero for invalid call", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        [mockAsset, 0, mockRecipient]
      );
      const calldata = ethers.concat([
        ethers.id("supply(address,uint256,address)").slice(0, 10),
        data,
      ]);

      const gasEstimate = await lendingModule.estimateGas(mockProtocol.address, calldata);
      expect(gasEstimate).to.equal(0);
    });
  });

  describe("Access Control", function () {
    it("Should only allow agent to execute", async function () {
      const data = ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "address"],
        ["0x1234567890123456789012345678901234567890", ethers.parseEther("100"), owner.address]
      );
      const calldata = ethers.concat([
        ethers.id("supply(address,uint256,address)").slice(0, 10),
        data,
      ]);

      await expect(
        lendingModule.connect(user1).execute(mockProtocol.address, calldata)
      ).to.be.revertedWithCustomError(lendingModule, "UnauthorizedCaller");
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

      expect(await lendingModule.supportsInterface(interfaceId)).to.be.true;
    });
  });
});
