// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IRiskRegistry {
    struct ProtocolInfo {
        bool isApproved;
        uint8 riskScore;
        bool isAudited;
        uint256 tvl;
        uint256 lastUpdated;
    }

    function isProtocolApproved(address protocol) external view returns (bool);
    function getProtocolRiskScore(address protocol) external view returns (uint8);
    function getProtocolInfo(address protocol) external view returns (ProtocolInfo memory);
}
