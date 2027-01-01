// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";

// Public test faucet. Never use for real assets.
contract MockToken is ERC7984, ZamaEthereumConfig {
    constructor() ERC7984("Payroll Test", "cTEST", "") {}
    function fund(address to, uint64 amount) external {
        _mint(to, FHE.asEuint64(amount));
    }
}
