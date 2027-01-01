// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {Settlement} from "./Settlement.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {FHE, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

// The employer's backend calculates the total. No salary or bonus registry.
contract OffchainPayroll is Settlement {
    constructor(IERC7984 asset) Settlement(asset) {}

    function pay(address employee, uint32 period, externalEuint64 input, bytes calldata proof)
        external onlyEmployer nonReentrant {
        _start(employee, period, FHE.fromExternal(input, proof));
    }
}
