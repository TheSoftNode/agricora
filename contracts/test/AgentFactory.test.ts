import { expect } from "chai";
import { ethers } from "hardhat";
import { AgentFactory, RiskRegistry, AgricoraAgent } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("AgentFactory", function () {
  let agentFactory: AgentFactory;
  let riskRegistry: RiskRegistry;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;

  const defaultConfig = {
    riskProfile: 1,
    maxSinglePoolPercentage: 25,
    minAPYThreshold: ethers.parseUnits("5", 16),
    allowVolatileAssets: true,
    rebalanceThreshold: ethers.parseUnits("2", 16),
  };

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const RiskRegistry = await ethers.getContractFactory("RiskRegistry");
    riskRegistry = await RiskRegistry.deploy();
    await riskRegistry.waitForDeployment();

    const AgentFactory = await ethers.getContractFactory("AgentFactory");
    agentFactory = await AgentFactory.deploy(await riskRegistry.getAddress());
    await agentFactory.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      expect(await agentFactory.owner()).to.equal(owner.address);
    });

    it("Should set the right risk registry", async function () {
      expect(await agentFactory.riskRegistry()).to.equal(await riskRegistry.getAddress());
    });

    it("Should initialize totalAgentsCreated to 0", async function () {
      expect(await agentFactory.totalAgentsCreated()).to.equal(0);
    });

    it("Should not be paused initially", async function () {
      expect(await agentFactory.paused()).to.be.false;
    });

    it("Should reject zero address for risk registry", async function () {
      const AgentFactory = await ethers.getContractFactory("AgentFactory");
      await expect(AgentFactory.deploy(ethers.ZeroAddress)).to.be.revertedWith(
        "AgentFactory: zero address"
      );
    });
  });

  describe("Agent Deployment", function () {
    it("Should deploy a new agent successfully", async function () {
      const tx = await agentFactory.connect(user1).deployAgent(defaultConfig);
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

      expect(event).to.not.be.undefined;

      const parsed = agentFactory.interface.parseLog({
        topics: event!.topics as string[],
        data: event!.data,
      });

      expect(parsed?.args[0]).to.equal(user1.address);
      expect(parsed?.args[2]).to.equal(defaultConfig.riskProfile);
    });

    it("Should increment totalAgentsCreated", async function () {
      await agentFactory.connect(user1).deployAgent(defaultConfig);
      expect(await agentFactory.totalAgentsCreated()).to.equal(1);

      await agentFactory.connect(user2).deployAgent(defaultConfig);
      expect(await agentFactory.totalAgentsCreated()).to.equal(2);
    });

    it("Should track user agents correctly", async function () {
      await agentFactory.connect(user1).deployAgent(defaultConfig);
      await agentFactory.connect(user1).deployAgent(defaultConfig);

      const userAgents = await agentFactory.getUserAgents(user1.address);
      expect(userAgents.length).to.equal(2);
    });

    it("Should add agent to allAgents array", async function () {
      await agentFactory.connect(user1).deployAgent(defaultConfig);

      const allAgents = await agentFactory.getAllAgents();
      expect(allAgents.length).to.equal(1);
    });

    it("Should reject invalid maxSinglePoolPercentage (0)", async function () {
      const invalidConfig = { ...defaultConfig, maxSinglePoolPercentage: 0 };
      await expect(
        agentFactory.connect(user1).deployAgent(invalidConfig)
      ).to.be.revertedWith("AgentFactory: invalid pool percentage");
    });

    it("Should reject invalid maxSinglePoolPercentage (>100)", async function () {
      const invalidConfig = { ...defaultConfig, maxSinglePoolPercentage: 101 };
      await expect(
        agentFactory.connect(user1).deployAgent(invalidConfig)
      ).to.be.revertedWith("AgentFactory: invalid pool percentage");
    });

    it("Should reject zero minAPYThreshold", async function () {
      const invalidConfig = { ...defaultConfig, minAPYThreshold: 0 };
      await expect(
        agentFactory.connect(user1).deployAgent(invalidConfig)
      ).to.be.revertedWith("AgentFactory: invalid APY threshold");
    });

    it("Should reject zero rebalanceThreshold", async function () {
      const invalidConfig = { ...defaultConfig, rebalanceThreshold: 0 };
      await expect(
        agentFactory.connect(user1).deployAgent(invalidConfig)
      ).to.be.revertedWith("AgentFactory: invalid rebalance threshold");
    });

    it("Should reject deployment when paused", async function () {
      await agentFactory.setPaused(true);

      await expect(
        agentFactory.connect(user1).deployAgent(defaultConfig)
      ).to.be.revertedWith("AgentFactory: factory is paused");
    });

    it("Should deploy agents with different risk profiles", async function () {
      const configs = [
        { ...defaultConfig, riskProfile: 0 },
        { ...defaultConfig, riskProfile: 1 },
        { ...defaultConfig, riskProfile: 2 },
      ];

      for (const config of configs) {
        await expect(agentFactory.connect(user1).deployAgent(config)).to.not.be.reverted;
      }

      const userAgents = await agentFactory.getUserAgents(user1.address);
      expect(userAgents.length).to.equal(3);
    });
  });

  describe("Agent Queries", function () {
    let agentAddress: string;

    beforeEach(async function () {
      const tx = await agentFactory.connect(user1).deployAgent(defaultConfig);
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

      agentAddress = parsed?.args[1];
    });

    it("Should return correct user agents", async function () {
      const userAgents = await agentFactory.getUserAgents(user1.address);
      expect(userAgents.length).to.equal(1);
      expect(userAgents[0]).to.equal(agentAddress);
    });

    it("Should return correct agent count", async function () {
      expect(await agentFactory.getAgentCount(user1.address)).to.equal(1);

      await agentFactory.connect(user1).deployAgent(defaultConfig);
      expect(await agentFactory.getAgentCount(user1.address)).to.equal(2);
    });

    it("Should validate agent addresses correctly", async function () {
      expect(await agentFactory.isAgentValid(agentAddress)).to.be.true;
      expect(await agentFactory.isAgentValid(user2.address)).to.be.false;
    });

    it("Should return all agents", async function () {
      await agentFactory.connect(user2).deployAgent(defaultConfig);

      const allAgents = await agentFactory.getAllAgents();
      expect(allAgents.length).to.equal(2);
    });
  });

  describe("Pause Functionality", function () {
    it("Should pause the factory", async function () {
      await expect(agentFactory.setPaused(true))
        .to.emit(agentFactory, "FactoryPaused")
        .withArgs(true);

      expect(await agentFactory.paused()).to.be.true;
    });

    it("Should unpause the factory", async function () {
      await agentFactory.setPaused(true);

      await expect(agentFactory.setPaused(false))
        .to.emit(agentFactory, "FactoryPaused")
        .withArgs(false);

      expect(await agentFactory.paused()).to.be.false;
    });

    it("Should only allow owner to pause", async function () {
      await expect(
        agentFactory.connect(user1).setPaused(true)
      ).to.be.revertedWith("AgentFactory: caller is not owner");
    });
  });

  describe("Ownership", function () {
    it("Should transfer ownership", async function () {
      await expect(agentFactory.transferOwnership(user1.address))
        .to.emit(agentFactory, "OwnershipTransferred")
        .withArgs(owner.address, user1.address);

      expect(await agentFactory.owner()).to.equal(user1.address);
    });

    it("Should reject zero address on ownership transfer", async function () {
      await expect(
        agentFactory.transferOwnership(ethers.ZeroAddress)
      ).to.be.revertedWith("AgentFactory: zero address");
    });

    it("Should only allow owner to transfer ownership", async function () {
      await expect(
        agentFactory.connect(user1).transferOwnership(user2.address)
      ).to.be.revertedWith("AgentFactory: caller is not owner");
    });
  });

  describe("Deployed Agent Properties", function () {
    let agent: AgricoraAgent;

    beforeEach(async function () {
      const tx = await agentFactory.connect(user1).deployAgent(defaultConfig);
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
    });

    it("Should set correct owner on deployed agent", async function () {
      expect(await agent.owner()).to.equal(user1.address);
    });

    it("Should set correct factory on deployed agent", async function () {
      expect(await agent.factory()).to.equal(await agentFactory.getAddress());
    });

    it("Should set correct risk registry on deployed agent", async function () {
      expect(await agent.riskRegistry()).to.equal(await riskRegistry.getAddress());
    });

    it("Should not be paused initially", async function () {
      expect(await agent.paused()).to.be.false;
    });
  });
});
