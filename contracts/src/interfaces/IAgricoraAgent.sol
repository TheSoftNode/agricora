// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAgricoraAgent {
    enum RiskProfile { CONSERVATIVE, BALANCED, AGGRESSIVE }

    struct Position {
        address protocol;
        address asset;
        uint256 amount;
        uint256 timestamp;
        bytes32 positionType;
    }

    struct AgentConfig {
        RiskProfile riskProfile;
        uint256 maxSinglePoolPercentage;
        uint256 minAPYThreshold;
        bool allowVolatileAssets;
        uint256 rebalanceThreshold;
    }

    event Deposited(address indexed user, address indexed asset, uint256 amount);
    event Withdrawn(address indexed user, address indexed asset, uint256 amount);
    event PositionOpened(address indexed protocol, address indexed asset, uint256 amount, bytes32 positionType);
    event PositionClosed(address indexed protocol, address indexed asset, uint256 amount);
    event Rebalanced(address indexed fromProtocol, address indexed toProtocol, uint256 amount);
    event RewardsCompounded(address indexed protocol, uint256 amount);
    event ConfigUpdated(RiskProfile newRiskProfile);

    function deposit(address asset, uint256 amount) external;
    function withdraw(address asset, uint256 amount) external;
    function execute(address target, bytes calldata data) external returns (bytes memory);
    function getPositions() external view returns (Position[] memory);
    function getTotalValue() external view returns (uint256);
    function updateConfig(AgentConfig calldata newConfig) external;
}
