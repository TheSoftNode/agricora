// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IModule.sol";

interface ILendingProtocol {
    function supply(address asset, uint256 amount, address onBehalfOf) external;
    function withdraw(address asset, uint256 amount, address to) external returns (uint256);
    function borrow(address asset, uint256 amount, address onBehalfOf) external;
    function repay(address asset, uint256 amount, address onBehalfOf) external returns (uint256);
}

contract LendingModule is IModule {
    address public immutable agent;

    bytes4 private constant SUPPLY_SELECTOR = bytes4(keccak256("supply(address,uint256,address)"));
    bytes4 private constant WITHDRAW_SELECTOR = bytes4(keccak256("withdraw(address,uint256,address)"));
    bytes4 private constant BORROW_SELECTOR = bytes4(keccak256("borrow(address,uint256,address)"));
    bytes4 private constant REPAY_SELECTOR = bytes4(keccak256("repay(address,uint256,address)"));

    error UnauthorizedCaller();
    error InvalidTarget();
    error InvalidFunction();
    error ExecutionFailed();
    error InvalidAmount();

    modifier onlyAgent() {
        if (msg.sender != agent) revert UnauthorizedCaller();
        _;
    }

    constructor(address _agent) {
        require(_agent != address(0), "LendingModule: zero address");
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
    ) public pure override returns (bool) {
        if (target == address(0)) return false;
        if (data.length < 4) return false;

        bytes4 selector = bytes4(data[:4]);

        if (selector == SUPPLY_SELECTOR) {
            return _validateSupply(data);
        } else if (selector == WITHDRAW_SELECTOR) {
            return _validateWithdraw(data);
        } else if (selector == BORROW_SELECTOR) {
            return _validateBorrow(data);
        } else if (selector == REPAY_SELECTOR) {
            return _validateRepay(data);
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

            if (selector == SUPPLY_SELECTOR) {
                return 150000;
            } else if (selector == WITHDRAW_SELECTOR) {
                return 120000;
            } else if (selector == BORROW_SELECTOR) {
                return 180000;
            } else if (selector == REPAY_SELECTOR) {
                return 130000;
            }

            return 100000;
        } catch {
            return 0;
        }
    }

    function _validateSupply(bytes calldata data) internal pure returns (bool) {
        if (data.length < 100) return false;

        (, uint256 amount,) = abi.decode(data[4:], (address, uint256, address));

        return amount > 0;
    }

    function _validateWithdraw(bytes calldata data) internal pure returns (bool) {
        if (data.length < 100) return false;

        (, uint256 amount,) = abi.decode(data[4:], (address, uint256, address));

        return amount > 0;
    }

    function _validateBorrow(bytes calldata data) internal pure returns (bool) {
        if (data.length < 100) return false;

        (, uint256 amount,) = abi.decode(data[4:], (address, uint256, address));

        return amount > 0;
    }

    function _validateRepay(bytes calldata data) internal pure returns (bool) {
        if (data.length < 100) return false;

        (, uint256 amount,) = abi.decode(data[4:], (address, uint256, address));

        return amount > 0;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IModule).interfaceId;
    }
}
