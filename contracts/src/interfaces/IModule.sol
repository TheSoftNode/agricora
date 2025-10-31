// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IModule {
    function execute(
        address target,
        bytes calldata data
    ) external returns (bytes memory);

    function validateExecution(
        address target,
        bytes calldata data
    ) external view returns (bool);

    function estimateGas(
        address target,
        bytes calldata data
    ) external view returns (uint256);
}
