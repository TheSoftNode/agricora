// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IModule.sol";

interface ILiquidityPool {
    function addLiquidity(
        address tokenA,
        address tokenB,
        uint256 amountADesired,
        uint256 amountBDesired,
        uint256 amountAMin,
        uint256 amountBMin,
        address to,
        uint256 deadline
    ) external returns (uint256 amountA, uint256 amountB, uint256 liquidity);

    function removeLiquidity(
        address tokenA,
        address tokenB,
        uint256 liquidity,
        uint256 amountAMin,
        uint256 amountBMin,
        address to,
        uint256 deadline
    ) external returns (uint256 amountA, uint256 amountB);
}

interface IStakingPool {
    function stake(uint256 amount) external;
    function unstake(uint256 amount) external;
    function claimRewards() external returns (uint256);
    function getRewards(address account) external view returns (uint256);
}

contract LiquidityModule is IModule {
    address public immutable agent;

    bytes4 private constant ADD_LIQUIDITY_SELECTOR =
        bytes4(keccak256("addLiquidity(address,address,uint256,uint256,uint256,uint256,address,uint256)"));
    bytes4 private constant REMOVE_LIQUIDITY_SELECTOR =
        bytes4(keccak256("removeLiquidity(address,address,uint256,uint256,uint256,address,uint256)"));
    bytes4 private constant STAKE_SELECTOR = bytes4(keccak256("stake(uint256)"));
    bytes4 private constant UNSTAKE_SELECTOR = bytes4(keccak256("unstake(uint256)"));
    bytes4 private constant CLAIM_REWARDS_SELECTOR = bytes4(keccak256("claimRewards()"));

    uint256 private constant MAX_SLIPPAGE = 500;
    uint256 private constant SLIPPAGE_DENOMINATOR = 10000;

    error UnauthorizedCaller();
    error InvalidTarget();
    error InvalidFunction();
    error ExecutionFailed();
    error InvalidAmount();
    error InvalidTokenPair();
    error ExcessiveSlippage();
    error ExpiredDeadline();

    modifier onlyAgent() {
        if (msg.sender != agent) revert UnauthorizedCaller();
        _;
    }

    constructor(address _agent) {
        require(_agent != address(0), "LiquidityModule: zero address");
        agent = _agent;
    }

    function execute(
        address target,
        bytes calldata data
    ) external override onlyAgent returns (bytes memory) {
        if (target == address(0)) revert InvalidTarget();
        if (!validateExecution(target, data)) revert InvalidFunction();

        (bool success, bytes memory result) = target.call(data);
        if (!success) revert ExecutionFailed();

        return result;
    }

    function validateExecution(
        address target,
        bytes calldata data
    ) public view override returns (bool) {
        if (target == address(0)) return false;
        if (data.length < 4) return false;

        bytes4 selector = bytes4(data[:4]);

        if (selector == ADD_LIQUIDITY_SELECTOR) {
            return _validateAddLiquidity(data);
        } else if (selector == REMOVE_LIQUIDITY_SELECTOR) {
            return _validateRemoveLiquidity(data);
        } else if (selector == STAKE_SELECTOR) {
            return _validateStake(data);
        } else if (selector == UNSTAKE_SELECTOR) {
            return _validateUnstake(data);
        } else if (selector == CLAIM_REWARDS_SELECTOR) {
            return _validateClaimRewards(data);
        }

        return false;
    }

    function estimateGas(
        address target,
        bytes calldata data
    ) external view override returns (uint256) {
        try this.validateExecution(target, data) returns (bool valid) {
            if (!valid) return 0;

            bytes4 selector = bytes4(data[:4]);

            if (selector == ADD_LIQUIDITY_SELECTOR) {
                return 250000;
            } else if (selector == REMOVE_LIQUIDITY_SELECTOR) {
                return 200000;
            } else if (selector == STAKE_SELECTOR) {
                return 150000;
            } else if (selector == UNSTAKE_SELECTOR) {
                return 180000;
            } else if (selector == CLAIM_REWARDS_SELECTOR) {
                return 120000;
            }

            return 150000;
        } catch {
            return 0;
        }
    }

    function _validateAddLiquidity(bytes calldata data) internal view returns (bool) {
        if (data.length < 260) return false;

        (
            address tokenA,
            address tokenB,
            uint256 amountADesired,
            uint256 amountBDesired,
            uint256 amountAMin,
            uint256 amountBMin,
            ,
            uint256 deadline
        ) = abi.decode(
            data[4:],
            (address, address, uint256, uint256, uint256, uint256, address, uint256)
        );

        if (tokenA == address(0) || tokenB == address(0)) return false;
        if (tokenA == tokenB) return false;
        if (amountADesired == 0 || amountBDesired == 0) return false;
        if (amountAMin == 0 || amountBMin == 0) return false;
        if (deadline < block.timestamp) return false;

        uint256 slippageA = ((amountADesired - amountAMin) * SLIPPAGE_DENOMINATOR) / amountADesired;
        uint256 slippageB = ((amountBDesired - amountBMin) * SLIPPAGE_DENOMINATOR) / amountBDesired;

        if (slippageA > MAX_SLIPPAGE || slippageB > MAX_SLIPPAGE) return false;

        return true;
    }

    function _validateRemoveLiquidity(bytes calldata data) internal view returns (bool) {
        if (data.length < 228) return false;

        (
            address tokenA,
            address tokenB,
            uint256 liquidity,
            uint256 amountAMin,
            uint256 amountBMin,
            ,
            uint256 deadline
        ) = abi.decode(
            data[4:],
            (address, address, uint256, uint256, uint256, address, uint256)
        );

        if (tokenA == address(0) || tokenB == address(0)) return false;
        if (tokenA == tokenB) return false;
        if (liquidity == 0) return false;
        if (amountAMin == 0 || amountBMin == 0) return false;
        if (deadline < block.timestamp) return false;

        return true;
    }

    function _validateStake(bytes calldata data) internal pure returns (bool) {
        if (data.length < 36) return false;

        uint256 amount = abi.decode(data[4:], (uint256));

        return amount > 0;
    }

    function _validateUnstake(bytes calldata data) internal pure returns (bool) {
        if (data.length < 36) return false;

        uint256 amount = abi.decode(data[4:], (uint256));

        return amount > 0;
    }

    function _validateClaimRewards(bytes calldata data) internal pure returns (bool) {
        return data.length == 4;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IModule).interfaceId;
    }
}
