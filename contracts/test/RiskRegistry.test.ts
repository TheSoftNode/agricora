import { expect } from "chai";
import { ethers } from "hardhat";
import { RiskRegistry } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("RiskRegistry", function () {
  let riskRegistry: RiskRegistry;
  let owner: SignerWithAddress;
  let addr1: SignerWithAddress;
  let addr2: SignerWithAddress;
  let protocolAddress: string;

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();

    const RiskRegistry = await ethers.getContractFactory("RiskRegistry");
    riskRegistry = await RiskRegistry.deploy();
    await riskRegistry.waitForDeployment();

    protocolAddress = addr1.address;
  });

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      expect(await riskRegistry.owner()).to.equal(owner.address);
    });
  });

  describe("Protocol Management", function () {
    describe("Adding Protocols", function () {
      it("Should add a new protocol successfully", async function () {
        await expect(
          riskRegistry.addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"))
        )
          .to.emit(riskRegistry, "ProtocolAdded")
          .withArgs(protocolAddress, 50, true);

        expect(await riskRegistry.isProtocolApproved(protocolAddress)).to.be.true;
      });

      it("Should store protocol info correctly", async function () {
        const tvl = ethers.parseEther("1000000");
        await riskRegistry.addProtocol(protocolAddress, 50, true, tvl);

        const info = await riskRegistry.getProtocolInfo(protocolAddress);
        expect(info.isApproved).to.be.true;
        expect(info.riskScore).to.equal(50);
        expect(info.isAudited).to.be.true;
        expect(info.tvl).to.equal(tvl);
      });

      it("Should reject zero address", async function () {
        await expect(
          riskRegistry.addProtocol(ethers.ZeroAddress, 50, true, ethers.parseEther("1000000"))
        ).to.be.revertedWith("RiskRegistry: zero address");
      });

      it("Should reject invalid risk score", async function () {
        await expect(
          riskRegistry.addProtocol(protocolAddress, 101, true, ethers.parseEther("1000000"))
        ).to.be.revertedWith("RiskRegistry: invalid risk score");
      });

      it("Should reject duplicate protocol", async function () {
        await riskRegistry.addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"));

        await expect(
          riskRegistry.addProtocol(protocolAddress, 60, true, ethers.parseEther("2000000"))
        ).to.be.revertedWith("RiskRegistry: protocol exists");
      });

      it("Should only allow owner to add protocols", async function () {
        await expect(
          riskRegistry.connect(addr1).addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"))
        ).to.be.revertedWith("RiskRegistry: caller is not owner");
      });
    });

    describe("Updating Protocols", function () {
      beforeEach(async function () {
        await riskRegistry.addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"));
      });

      it("Should update protocol successfully", async function () {
        await expect(
          riskRegistry.updateProtocol(protocolAddress, 60, ethers.parseEther("2000000"))
        )
          .to.emit(riskRegistry, "ProtocolUpdated")
          .withArgs(protocolAddress, 60, ethers.parseEther("2000000"));

        const info = await riskRegistry.getProtocolInfo(protocolAddress);
        expect(info.riskScore).to.equal(60);
        expect(info.tvl).to.equal(ethers.parseEther("2000000"));
      });

      it("Should reject updating non-existent protocol", async function () {
        await expect(
          riskRegistry.updateProtocol(addr2.address, 60, ethers.parseEther("2000000"))
        ).to.be.revertedWith("RiskRegistry: protocol not approved");
      });

      it("Should reject invalid risk score on update", async function () {
        await expect(
          riskRegistry.updateProtocol(protocolAddress, 101, ethers.parseEther("2000000"))
        ).to.be.revertedWith("RiskRegistry: invalid risk score");
      });

      it("Should only allow owner to update protocols", async function () {
        await expect(
          riskRegistry.connect(addr1).updateProtocol(protocolAddress, 60, ethers.parseEther("2000000"))
        ).to.be.revertedWith("RiskRegistry: caller is not owner");
      });
    });

    describe("Removing Protocols", function () {
      beforeEach(async function () {
        await riskRegistry.addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"));
      });

      it("Should remove protocol successfully", async function () {
        await expect(riskRegistry.removeProtocol(protocolAddress))
          .to.emit(riskRegistry, "ProtocolRemoved")
          .withArgs(protocolAddress);

        expect(await riskRegistry.isProtocolApproved(protocolAddress)).to.be.false;
      });

      it("Should reject removing non-existent protocol", async function () {
        await expect(
          riskRegistry.removeProtocol(addr2.address)
        ).to.be.revertedWith("RiskRegistry: protocol not approved");
      });

      it("Should only allow owner to remove protocols", async function () {
        await expect(
          riskRegistry.connect(addr1).removeProtocol(protocolAddress)
        ).to.be.revertedWith("RiskRegistry: caller is not owner");
      });
    });
  });

  describe("Protocol Queries", function () {
    beforeEach(async function () {
      await riskRegistry.addProtocol(protocolAddress, 50, true, ethers.parseEther("1000000"));
    });

    it("Should return correct protocol approval status", async function () {
      expect(await riskRegistry.isProtocolApproved(protocolAddress)).to.be.true;
      expect(await riskRegistry.isProtocolApproved(addr2.address)).to.be.false;
    });

    it("Should return correct risk score", async function () {
      expect(await riskRegistry.getProtocolRiskScore(protocolAddress)).to.equal(50);
    });

    it("Should revert when querying risk score of non-approved protocol", async function () {
      await expect(
        riskRegistry.getProtocolRiskScore(addr2.address)
      ).to.be.revertedWith("RiskRegistry: protocol not approved");
    });

    it("Should return all protocols", async function () {
      await riskRegistry.addProtocol(addr2.address, 40, true, ethers.parseEther("500000"));

      const protocols = await riskRegistry.getAllProtocols();
      expect(protocols.length).to.equal(2);
      expect(protocols).to.include(protocolAddress);
      expect(protocols).to.include(addr2.address);
    });
  });

  describe("Ownership", function () {
    it("Should transfer ownership", async function () {
      await riskRegistry.transferOwnership(addr1.address);
      expect(await riskRegistry.owner()).to.equal(addr1.address);
    });

    it("Should reject zero address on ownership transfer", async function () {
      await expect(
        riskRegistry.transferOwnership(ethers.ZeroAddress)
      ).to.be.revertedWith("RiskRegistry: zero address");
    });

    it("Should only allow owner to transfer ownership", async function () {
      await expect(
        riskRegistry.connect(addr1).transferOwnership(addr2.address)
      ).to.be.revertedWith("RiskRegistry: caller is not owner");
    });
  });
});
