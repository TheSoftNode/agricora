// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IRiskRegistry.sol";

contract RiskRegistry is IRiskRegistry {
    address public owner;
    mapping(address => ProtocolInfo) private protocols;
    address[] private protocolList;

    event ProtocolAdded(address indexed protocol, uint8 riskScore, bool isAudited);
    event ProtocolUpdated(address indexed protocol, uint8 riskScore, uint256 tvl);
    event ProtocolRemoved(address indexed protocol);

    modifier onlyOwner() {
        require(msg.sender == owner, "RiskRegistry: caller is not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function addProtocol(
        address protocol,
        uint8 riskScore,
        bool isAudited,
        uint256 tvl
    ) external onlyOwner {
        require(protocol != address(0), "RiskRegistry: zero address");
        require(riskScore <= 100, "RiskRegistry: invalid risk score");
        require(!protocols[protocol].isApproved, "RiskRegistry: protocol exists");

        protocols[protocol] = ProtocolInfo({
            isApproved: true,
            riskScore: riskScore,
            isAudited: isAudited,
            tvl: tvl,
            lastUpdated: block.timestamp
        });

        protocolList.push(protocol);
        emit ProtocolAdded(protocol, riskScore, isAudited);
    }

    function updateProtocol(
        address protocol,
        uint8 riskScore,
        uint256 tvl
    ) external onlyOwner {
        require(protocols[protocol].isApproved, "RiskRegistry: protocol not approved");
        require(riskScore <= 100, "RiskRegistry: invalid risk score");

        protocols[protocol].riskScore = riskScore;
        protocols[protocol].tvl = tvl;
        protocols[protocol].lastUpdated = block.timestamp;

        emit ProtocolUpdated(protocol, riskScore, tvl);
    }

    function removeProtocol(address protocol) external onlyOwner {
        require(protocols[protocol].isApproved, "RiskRegistry: protocol not approved");

        protocols[protocol].isApproved = false;

        for (uint256 i = 0; i < protocolList.length; i++) {
            if (protocolList[i] == protocol) {
                protocolList[i] = protocolList[protocolList.length - 1];
                protocolList.pop();
                break;
            }
        }

        emit ProtocolRemoved(protocol);
    }

    function isProtocolApproved(address protocol) external view override returns (bool) {
        return protocols[protocol].isApproved;
    }

    function getProtocolRiskScore(address protocol) external view override returns (uint8) {
        require(protocols[protocol].isApproved, "RiskRegistry: protocol not approved");
        return protocols[protocol].riskScore;
    }

    function getProtocolInfo(address protocol) external view override returns (ProtocolInfo memory) {
        require(protocols[protocol].isApproved, "RiskRegistry: protocol not approved");
        return protocols[protocol];
    }

    function getAllProtocols() external view returns (address[] memory) {
        return protocolList;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "RiskRegistry: zero address");
        owner = newOwner;
    }
}
