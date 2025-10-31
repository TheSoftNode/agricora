// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IModule.sol";

interface IDexRouter {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);

    function swapTokensForExactTokens(
        uint256 amountOut,
        uint256 amountInMax,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);

    function getAmountsOut(uint256 amountIn, address[] calldata path)
        external
        view
        returns (uint256[] memory amounts);
}

contract DexModule is IModule {
    address public immutable agent;

    bytes4 private constant SWAP_EXACT_IN_SELECTOR =
        bytes4(keccak256("swapExactTokensForTokens(uint256,uint256,address[],address,uint256)"));
    bytes4 private constant SWAP_EXACT_OUT_SELECTOR =
        bytes4(keccak256("swapTokensForExactTokens(uint256,uint256,address[],address,uint256)"));

    uint256 private constant MAX_SLIPPAGE = 500;
    uint256 private constant SLIPPAGE_DENOMINATOR = 10000;
    uint256 private constant MAX_PATH_LENGTH = 4;

    error UnauthorizedCaller();
    error InvalidTarget();
    error InvalidFunction();
    error ExecutionFailed();
    error InvalidAmount();
    error InvalidPath();
    error ExcessiveSlippage();
    error ExpiredDeadline();

    modifier onlyAgent() {
        if (msg.sender != agent) revert UnauthorizedCaller();
        _;
    }

    constructor(address _agent) {
        require(_agent != address(0), "DexModule: zero address");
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

        if (selector == SWAP_EXACT_IN_SELECTOR) {
            return _validateSwapExactIn(data);
        } else if (selector == SWAP_EXACT_OUT_SELECTOR) {
            return _validateSwapExactOut(data);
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

            if (selector == SWAP_EXACT_IN_SELECTOR || selector == SWAP_EXACT_OUT_SELECTOR) {
                (,,address[] memory path,,) = abi.decode(
                    data[4:],
                    (uint256, uint256, address[], address, uint256)
                );

                return 120000 + (path.length * 30000);
            }

            return 150000;
        } catch {
            return 0;
        }
    }

    function _validateSwapExactIn(bytes calldata data) internal view returns (bool) {
        if (data.length < 164) return false;

        (
            uint256 amountIn,
            uint256 amountOutMin,
            address[] memory path,
            ,
            uint256 deadline
        ) = abi.decode(data[4:], (uint256, uint256, address[], address, uint256));

        if (amountIn == 0) return false;
        if (amountOutMin == 0) return false;
        if (path.length < 2 || path.length > MAX_PATH_LENGTH) return false;
        if (deadline < block.timestamp) return false;

        for (uint256 i = 0; i < path.length; i++) {
            if (path[i] == address(0)) return false;
        }

        return _validateSlippage(amountIn, amountOutMin, path);
    }

    function _validateSwapExactOut(bytes calldata data) internal view returns (bool) {
        if (data.length < 164) return false;

        (
            uint256 amountOut,
            uint256 amountInMax,
            address[] memory path,
            ,
            uint256 deadline
        ) = abi.decode(data[4:], (uint256, uint256, address[], address, uint256));

        if (amountOut == 0) return false;
        if (amountInMax == 0) return false;
        if (path.length < 2 || path.length > MAX_PATH_LENGTH) return false;
        if (deadline < block.timestamp) return false;

        for (uint256 i = 0; i < path.length; i++) {
            if (path[i] == address(0)) return false;
        }

        return true;
    }

    function _validateSlippage(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] memory path
    ) internal pure returns (bool) {
        if (path.length < 2) return false;

        uint256 expectedSlippage = (amountIn * MAX_SLIPPAGE) / SLIPPAGE_DENOMINATOR;
        uint256 minAcceptable = amountIn - expectedSlippage;

        return amountOutMin >= (minAcceptable * 90) / 100;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IModule).interfaceId;
    }
}
