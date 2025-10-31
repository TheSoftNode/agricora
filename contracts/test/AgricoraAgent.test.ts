import { expect } from "chai";
import { ethers } from "hardhat";
import { AgricoraAgent, RiskRegistry, AgentFactory } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("AgricoraAgent", function () {
  let agent: AgricoraAgent;
  let riskRegistry: RiskRegistry;
  let agentFactory: AgentFactory;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let protocol: SignerWithAddress;
  let mockToken: any;

  const defaultConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  beforeEach(async function () {
    [owner, user1, protocol] = await ethers.getSigners();

    const RiskRegistry = await ethers.getContractFactory("RiskRegistry");
    riskRegistry = (await RiskRegistry.deploy()) as unknown as RiskRegistry;
    await riskRegistry.waitForDeployment();

    const AgentFactory = await ethers.getContractFactory("AgentFactory");
    agentFactory = (await AgentFactory.deploy(await riskRegistry.getAddress())) as unknown as AgentFactory;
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
    agent = (await ethers.getContractAt("AgricoraAgent", agentAddress)) as unknown as AgricoraAgent;

    const MockERC20 = await ethers.getContractFactory("MockERC20");
    mockToken = await MockERC20.deploy("Mock Token", "MTK");
    await mockToken.waitForDeployment();
    await mockToken.mint(owner.address, ethers.parseEther("10000"));
  });

  describe("Deployment", function () {
    it("Should set the correct owner", async function () {
      expect(await agent.owner()).to.equal(owner.address);
    });

    it("Should set the correct factory", async function () {
      expect(await agent.factory()).to.equal(await agentFactory.getAddress());
    });

    it("Should set the correct risk registry", async function () {
      expect(await agent.riskRegistry()).to.equal(await riskRegistry.getAddress());
    });

    it("Should not be paused initially", async function () {
      expect(await agent.paused()).to.be.false;
    });

    it("Should have zero total deposited", async function () {
      expect(await agent.totalDeposited()).to.equal(0);
    });

    it("Should have zero total withdrawn", async function () {
      expect(await agent.totalWithdrawn()).to.equal(0);
    });
  });

  describe("Configuration", function () {
    it("Should return correct config", async function () {
      const config = await agent.config();
      expect(config.riskProfile).to.equal(defaultConfig.riskProfile);
      expect(config.maxSinglePoolPercentage).to.equal(defaultConfig.maxSinglePoolPercentage);
      expect(config.minAPYThreshold).to.equal(defaultConfig.minAPYThreshold);
      expect(config.allowVolatileAssets).to.equal(defaultConfig.allowVolatileAssets);
      expect(config.rebalanceThreshold).to.equal(defaultConfig.rebalanceThreshold);
    });

    it("Should update config successfully", async function () {
      const newConfig = {
        riskProfile: 2,
        maxSinglePoolPercentage: 30,
        minAPYThreshold: ethers.parseUnits("10", 16),
        allowVolatileAssets: false,
        rebalanceThreshold: ethers.parseUnits("3", 16),
      };

      await expect(agent.updateConfig(newConfig))
        .to.emit(agent, "ConfigUpdated")
        .withArgs(newConfig.riskProfile);

      const config = await agent.config();
      expect(config.riskProfile).to.equal(newConfig.riskProfile);
      expect(config.maxSinglePoolPercentage).to.equal(newConfig.maxSinglePoolPercentage);
    });

    it("Should reject invalid maxSinglePoolPercentage in config update", async function () {
      const invalidConfig = { ...defaultConfig, maxSinglePoolPercentage: 101 };
      await expect(agent.updateConfig(invalidConfig)).to.be.revertedWith(
        "AgricoraAgent: invalid percentage"
      );
    });

    it("Should reject zero rebalanceThreshold in config update", async function () {
      const invalidConfig = { ...defaultConfig, rebalanceThreshold: 0 };
      await expect(agent.updateConfig(invalidConfig)).to.be.revertedWith(
        "AgricoraAgent: invalid threshold"
      );
    });

    it("Should only allow owner to update config", async function () {
      await expect(agent.connect(user1).updateConfig(defaultConfig)).to.be.revertedWith(
        "AgricoraAgent: caller is not owner"
      );
    });
  });

  describe("Deposits", function () {
    beforeEach(async function () {
      await mockToken.approve(await agent.getAddress(), ethers.parseEther("1000"));
    });

    it("Should deposit tokens successfully", async function () {
      const amount = ethers.parseEther("100");

      await expect(agent.deposit(await mockToken.getAddress(), amount))
        .to.emit(agent, "Deposited")
        .withArgs(owner.address, await mockToken.getAddress(), amount);

      expect(await agent.getAssetBalance(await mockToken.getAddress())).to.equal(amount);
      expect(await agent.totalDeposited()).to.equal(amount);
    });

    it("Should reject zero asset address", async function () {
      await expect(agent.deposit(ethers.ZeroAddress, ethers.parseEther("100"))).to.be.revertedWith(
        "AgricoraAgent: zero asset"
      );
    });

    it("Should reject zero amount", async function () {
      await expect(agent.deposit(await mockToken.getAddress(), 0)).to.be.revertedWith(
        "AgricoraAgent: zero amount"
      );
    });

    it("Should only allow owner to deposit", async function () {
      await expect(
        agent.connect(user1).deposit(await mockToken.getAddress(), ethers.parseEther("100"))
      ).to.be.revertedWith("AgricoraAgent: caller is not owner");
    });

    it("Should reject deposit when paused", async function () {
      await agent.pause();

      await expect(
        agent.deposit(await mockToken.getAddress(), ethers.parseEther("100"))
      ).to.be.revertedWith("AgricoraAgent: paused");
    });

    it("Should track multiple deposits", async function () {
      await agent.deposit(await mockToken.getAddress(), ethers.parseEther("100"));
      await agent.deposit(await mockToken.getAddress(), ethers.parseEther("50"));

      expect(await agent.getAssetBalance(await mockToken.getAddress())).to.equal(
        ethers.parseEther("150")
      );
      expect(await agent.totalDeposited()).to.equal(ethers.parseEther("150"));
    });
  });

  describe("Withdrawals", function () {
    beforeEach(async function () {
      await mockToken.approve(await agent.getAddress(), ethers.parseEther("1000"));
      await agent.deposit(await mockToken.getAddress(), ethers.parseEther("500"));
    });

    it("Should withdraw tokens successfully", async function () {
      const amount = ethers.parseEther("100");
      const balanceBefore = await mockToken.balanceOf(owner.address);

      await expect(agent.withdraw(await mockToken.getAddress(), amount))
        .to.emit(agent, "Withdrawn")
        .withArgs(owner.address, await mockToken.getAddress(), amount);

      expect(await agent.getAssetBalance(await mockToken.getAddress())).to.equal(
        ethers.parseEther("400")
      );
      expect(await agent.totalWithdrawn()).to.equal(amount);
      expect(await mockToken.balanceOf(owner.address)).to.equal(balanceBefore + amount);
    });

    it("Should reject zero asset address", async function () {
      await expect(agent.withdraw(ethers.ZeroAddress, ethers.parseEther("100"))).to.be.revertedWith(
        "AgricoraAgent: zero asset"
      );
    });

    it("Should reject zero amount", async function () {
      await expect(agent.withdraw(await mockToken.getAddress(), 0)).to.be.revertedWith(
        "AgricoraAgent: zero amount"
      );
    });

    it("Should reject insufficient balance", async function () {
      await expect(
        agent.withdraw(await mockToken.getAddress(), ethers.parseEther("1000"))
      ).to.be.revertedWith("AgricoraAgent: insufficient balance");
    });

    it("Should only allow owner to withdraw", async function () {
      await expect(
        agent.connect(user1).withdraw(await mockToken.getAddress(), ethers.parseEther("100"))
      ).to.be.revertedWith("AgricoraAgent: caller is not owner");
    });

    it("Should allow withdrawal when paused", async function () {
      await agent.pause();

      await expect(agent.withdraw(await mockToken.getAddress(), ethers.parseEther("100"))).to.not.be
        .reverted;
    });
  });

  describe("Execution", function () {
    beforeEach(async function () {
      await riskRegistry.addProtocol(protocol.address, 30, true, ethers.parseEther("1000000"));
    });

    it("Should execute on approved protocol with acceptable risk", async function () {
      const data = "0x";
      await expect(agent.execute(protocol.address, data)).to.not.be.reverted;
    });

    it("Should reject execution on zero address", async function () {
      await expect(agent.execute(ethers.ZeroAddress, "0x")).to.be.revertedWith(
        "AgricoraAgent: zero target"
      );
    });

    it("Should reject execution on non-approved protocol", async function () {
      await expect(agent.execute(user1.address, "0x")).to.be.revertedWith(
        "AgricoraAgent: protocol not approved"
      );
    });

    it("Should reject execution with unacceptable risk for conservative profile", async function () {
      const conservativeConfig = { ...defaultConfig, riskProfile: 0 };
      await agent.updateConfig(conservativeConfig);

      await riskRegistry.addProtocol(user1.address, 50, true, ethers.parseEther("1000000"));

      await expect(agent.execute(user1.address, "0x")).to.be.revertedWith(
        "AgricoraAgent: risk too high"
      );
    });

    it("Should only allow owner or factory to execute", async function () {
      await expect(agent.connect(user1).execute(protocol.address, "0x")).to.be.revertedWith(
        "AgricoraAgent: unauthorized"
      );
    });

    it("Should reject execution when paused", async function () {
      await agent.pause();

      await expect(agent.execute(protocol.address, "0x")).to.be.revertedWith(
        "AgricoraAgent: paused"
      );
    });
  });

  describe("Position Management", function () {
    beforeEach(async function () {
      await mockToken.approve(await agent.getAddress(), ethers.parseEther("1000"));
      await agent.deposit(await mockToken.getAddress(), ethers.parseEther("1000"));
      await riskRegistry.addProtocol(protocol.address, 30, true, ethers.parseEther("1000000"));
    });

    it("Should open position successfully", async function () {
      const amount = ethers.parseEther("200");
      const positionType = ethers.encodeBytes32String("LENDING");

      await expect(
        agent.openPosition(protocol.address, await mockToken.getAddress(), amount, positionType)
      )
        .to.emit(agent, "PositionOpened")
        .withArgs(protocol.address, await mockToken.getAddress(), amount, positionType);

      expect(await agent.getPositionCount()).to.equal(1);
      const positions = await agent.getPositions();
      expect(positions[0].protocol).to.equal(protocol.address);
      expect(positions[0].amount).to.equal(amount);
    });

    it("Should reject opening position exceeding max pool percentage", async function () {
      const amount = ethers.parseEther("300");
      const positionType = ethers.encodeBytes32String("LENDING");

      await expect(
        agent.openPosition(protocol.address, await mockToken.getAddress(), amount, positionType)
      ).to.be.revertedWith("AgricoraAgent: exceeds max pool percentage");
    });

    it("Should close position successfully", async function () {
      const amount = ethers.parseEther("200");
      const positionType = ethers.encodeBytes32String("LENDING");

      await agent.openPosition(
        protocol.address,
        await mockToken.getAddress(),
        amount,
        positionType
      );

      await expect(agent.closePosition(0))
        .to.emit(agent, "PositionClosed")
        .withArgs(protocol.address, await mockToken.getAddress(), amount);

      expect(await agent.getPositionCount()).to.equal(0);
      expect(await agent.getAssetBalance(await mockToken.getAddress())).to.equal(
        ethers.parseEther("1000")
      );
    });

    it("Should reject closing invalid position", async function () {
      await expect(agent.closePosition(0)).to.be.revertedWith("AgricoraAgent: invalid position");
    });
  });

  describe("Module Management", function () {
    it("Should approve module", async function () {
      expect(await agent.approvedModules(user1.address)).to.be.false;

      await agent.approveModule(user1.address, true);

      expect(await agent.approvedModules(user1.address)).to.be.true;
    });

    it("Should revoke module approval", async function () {
      await agent.approveModule(user1.address, true);
      await agent.approveModule(user1.address, false);

      expect(await agent.approvedModules(user1.address)).to.be.false;
    });

    it("Should reject zero address for module", async function () {
      await expect(agent.approveModule(ethers.ZeroAddress, true)).to.be.revertedWith(
        "AgricoraAgent: zero module"
      );
    });

    it("Should only allow owner to approve modules", async function () {
      await expect(agent.connect(user1).approveModule(user1.address, true)).to.be.revertedWith(
        "AgricoraAgent: caller is not owner"
      );
    });
  });

  describe("Pause Functionality", function () {
    it("Should pause the agent", async function () {
      await agent.pause();
      expect(await agent.paused()).to.be.true;
    });

    it("Should unpause the agent", async function () {
      await agent.pause();
      await agent.unpause();
      expect(await agent.paused()).to.be.false;
    });

    it("Should only allow owner to pause", async function () {
      await expect(agent.connect(user1).pause()).to.be.revertedWith(
        "AgricoraAgent: caller is not owner"
      );
    });

    it("Should only allow owner to unpause", async function () {
      await agent.pause();
      await expect(agent.connect(user1).unpause()).to.be.revertedWith(
        "AgricoraAgent: caller is not owner"
      );
    });
  });

  describe("Query Functions", function () {
    beforeEach(async function () {
      await mockToken.approve(await agent.getAddress(), ethers.parseEther("1000"));
      await agent.deposit(await mockToken.getAddress(), ethers.parseEther("1000"));
      await riskRegistry.addProtocol(protocol.address, 30, true, ethers.parseEther("1000000"));
    });

    it("Should return correct total value", async function () {
      const amount = ethers.parseEther("200");
      const positionType = ethers.encodeBytes32String("LENDING");

      await agent.openPosition(
        protocol.address,
        await mockToken.getAddress(),
        amount,
        positionType
      );

      expect(await agent.getTotalValue()).to.equal(amount);
    });

    it("Should return all positions", async function () {
      const positionType = ethers.encodeBytes32String("LENDING");

      await agent.openPosition(
        protocol.address,
        await mockToken.getAddress(),
        ethers.parseEther("100"),
        positionType
      );
      await agent.openPosition(
        protocol.address,
        await mockToken.getAddress(),
        ethers.parseEther("100"),
        positionType
      );

      const positions = await agent.getPositions();
      expect(positions.length).to.equal(2);
    });
  });
});
