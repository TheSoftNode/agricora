// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AgricoraAgent.sol";
import "./interfaces/IAgricoraAgent.sol";
import "./interfaces/IRiskRegistry.sol";

contract AgentFactory {
    address public immutable riskRegistry;
    address public owner;

    mapping(address => address[]) public userAgents;
    address[] public allAgents;

    uint256 public totalAgentsCreated;
    bool public paused;

    event AgentDeployed(
        address indexed owner,
        address indexed agentAddress,
        IAgricoraAgent.RiskProfile riskProfile,
        uint256 timestamp
    );
    event FactoryPaused(bool paused);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "AgentFactory: caller is not owner");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "AgentFactory: factory is paused");
        _;
    }

    constructor(address _riskRegistry) {
        require(_riskRegistry != address(0), "AgentFactory: zero address");
        riskRegistry = _riskRegistry;
        owner = msg.sender;
    }

    function deployAgent(
        IAgricoraAgent.AgentConfig calldata config
    ) external whenNotPaused returns (address) {
        require(config.maxSinglePoolPercentage > 0 && config.maxSinglePoolPercentage <= 100,
            "AgentFactory: invalid pool percentage");
        require(config.minAPYThreshold > 0, "AgentFactory: invalid APY threshold");
        require(config.rebalanceThreshold > 0, "AgentFactory: invalid rebalance threshold");

        AgricoraAgent agent = new AgricoraAgent(
            msg.sender,
            address(this),
            riskRegistry,
            config
        );

        address agentAddress = address(agent);

        userAgents[msg.sender].push(agentAddress);
        allAgents.push(agentAddress);
        totalAgentsCreated++;

        emit AgentDeployed(msg.sender, agentAddress, config.riskProfile, block.timestamp);

        return agentAddress;
    }

    function getUserAgents(address user) external view returns (address[] memory) {
        return userAgents[user];
    }

    function getAllAgents() external view returns (address[] memory) {
        return allAgents;
    }

    function getAgentCount(address user) external view returns (uint256) {
        return userAgents[user].length;
    }

    function isAgentValid(address agent) external view returns (bool) {
        for (uint256 i = 0; i < allAgents.length; i++) {
            if (allAgents[i] == agent) {
                return true;
            }
        }
        return false;
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit FactoryPaused(_paused);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "AgentFactory: zero address");
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }
}
