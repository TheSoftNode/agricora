// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IAgricoraAgent.sol";
import "./interfaces/IRiskRegistry.sol";
import "./interfaces/IModule.sol";

contract AgricoraAgent is IAgricoraAgent {
    address public immutable owner;
    address public immutable factory;
    IRiskRegistry public immutable riskRegistry;

    AgentConfig public config;
    Position[] private positions;
    mapping(address => uint256) public assetBalances;
    mapping(address => bool) public approvedModules;

    bool public paused;
    uint256 public totalDeposited;
    uint256 public totalWithdrawn;

    modifier onlyOwner() {
        require(msg.sender == owner, "AgricoraAgent: caller is not owner");
        _;
    }

    modifier onlyOwnerOrFactory() {
        require(msg.sender == owner || msg.sender == factory, "AgricoraAgent: unauthorized");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "AgricoraAgent: paused");
        _;
    }

    constructor(
        address _owner,
        address _factory,
        address _riskRegistry,
        AgentConfig memory _config
    ) {
        require(_owner != address(0), "AgricoraAgent: zero owner");
        require(_factory != address(0), "AgricoraAgent: zero factory");
        require(_riskRegistry != address(0), "AgricoraAgent: zero registry");
        require(_config.maxSinglePoolPercentage <= 100, "AgricoraAgent: invalid percentage");
        require(_config.rebalanceThreshold > 0, "AgricoraAgent: invalid threshold");

        owner = _owner;
        factory = _factory;
        riskRegistry = IRiskRegistry(_riskRegistry);
        config = _config;
    }

    function deposit(address asset, uint256 amount) external override onlyOwner whenNotPaused {
        require(asset != address(0), "AgricoraAgent: zero asset");
        require(amount > 0, "AgricoraAgent: zero amount");

        (bool success, bytes memory data) = asset.call(
            abi.encodeWithSignature("transferFrom(address,address,uint256)", msg.sender, address(this), amount)
        );
        require(success && (data.length == 0 || abi.decode(data, (bool))), "AgricoraAgent: transfer failed");

        assetBalances[asset] += amount;
        totalDeposited += amount;

        emit Deposited(msg.sender, asset, amount);
    }

    function withdraw(address asset, uint256 amount) external override onlyOwner {
        require(asset != address(0), "AgricoraAgent: zero asset");
        require(amount > 0, "AgricoraAgent: zero amount");
        require(assetBalances[asset] >= amount, "AgricoraAgent: insufficient balance");

        assetBalances[asset] -= amount;
        totalWithdrawn += amount;

        (bool success, bytes memory data) = asset.call(
            abi.encodeWithSignature("transfer(address,uint256)", msg.sender, amount)
        );
        require(success && (data.length == 0 || abi.decode(data, (bool))), "AgricoraAgent: transfer failed");

        emit Withdrawn(msg.sender, asset, amount);
    }

    function execute(
        address target,
        bytes calldata data
    ) external override onlyOwnerOrFactory whenNotPaused returns (bytes memory) {
        require(target != address(0), "AgricoraAgent: zero target");
        require(riskRegistry.isProtocolApproved(target), "AgricoraAgent: protocol not approved");

        uint8 riskScore = riskRegistry.getProtocolRiskScore(target);
        require(_isRiskAcceptable(riskScore), "AgricoraAgent: risk too high");

        (bool success, bytes memory result) = target.call(data);
        require(success, "AgricoraAgent: execution failed");

        return result;
    }

    function executeViaModule(
        address module,
        address target,
        bytes calldata data
    ) external onlyOwnerOrFactory whenNotPaused returns (bytes memory) {
        require(approvedModules[module], "AgricoraAgent: module not approved");
        require(IModule(module).validateExecution(target, data), "AgricoraAgent: validation failed");

        return IModule(module).execute(target, data);
    }

    function openPosition(
        address protocol,
        address asset,
        uint256 amount,
        bytes32 positionType
    ) external onlyOwnerOrFactory whenNotPaused {
        require(riskRegistry.isProtocolApproved(protocol), "AgricoraAgent: protocol not approved");
        require(amount > 0, "AgricoraAgent: zero amount");
        require(assetBalances[asset] >= amount, "AgricoraAgent: insufficient balance");

        uint256 totalValue = getTotalValue() + assetBalances[asset];
        require(
            (amount * 100) / totalValue <= config.maxSinglePoolPercentage,
            "AgricoraAgent: exceeds max pool percentage"
        );

        positions.push(Position({
            protocol: protocol,
            asset: asset,
            amount: amount,
            timestamp: block.timestamp,
            positionType: positionType
        }));

        assetBalances[asset] -= amount;

        emit PositionOpened(protocol, asset, amount, positionType);
    }

    function closePosition(uint256 positionIndex) external onlyOwnerOrFactory whenNotPaused {
        require(positionIndex < positions.length, "AgricoraAgent: invalid position");

        Position memory position = positions[positionIndex];

        positions[positionIndex] = positions[positions.length - 1];
        positions.pop();

        assetBalances[position.asset] += position.amount;

        emit PositionClosed(position.protocol, position.asset, position.amount);
    }

    function updateConfig(AgentConfig calldata newConfig) external override onlyOwner {
        require(newConfig.maxSinglePoolPercentage <= 100, "AgricoraAgent: invalid percentage");
        require(newConfig.rebalanceThreshold > 0, "AgricoraAgent: invalid threshold");

        config = newConfig;
        emit ConfigUpdated(newConfig.riskProfile);
    }

    function approveModule(address module, bool approved) external onlyOwner {
        require(module != address(0), "AgricoraAgent: zero module");
        approvedModules[module] = approved;
    }

    function pause() external onlyOwner {
        paused = true;
    }

    function unpause() external onlyOwner {
        paused = false;
    }

    function getPositions() external view override returns (Position[] memory) {
        return positions;
    }

    function getTotalValue() public view override returns (uint256) {
        uint256 total = 0;

        for (uint256 i = 0; i < positions.length; i++) {
            total += positions[i].amount;
        }

        return total;
    }

    function getAssetBalance(address asset) external view returns (uint256) {
        return assetBalances[asset];
    }

    function getPositionCount() external view returns (uint256) {
        return positions.length;
    }

    function _isRiskAcceptable(uint8 riskScore) internal view returns (bool) {
        if (config.riskProfile == RiskProfile.CONSERVATIVE) {
            return riskScore <= 30;
        } else if (config.riskProfile == RiskProfile.BALANCED) {
            return riskScore <= 60;
        } else {
            return riskScore <= 90;
        }
    }

    receive() external payable {}
}
