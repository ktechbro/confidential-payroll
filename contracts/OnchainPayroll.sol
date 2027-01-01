// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {Settlement} from "./Settlement.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {FHESafeMath} from "@openzeppelin/confidential-contracts/utils/FHESafeMath.sol";
import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

contract OnchainPayroll is Settlement {
    mapping(address => euint64) public salaries;
    mapping(address => mapping(uint32 => euint64)) public bonuses;
    mapping(address => mapping(uint32 => ebool)) public valid;

    constructor(IERC7984 asset) Settlement(asset) {}

    function setSalary(address employee, externalEuint64 input, bytes calldata proof) external onlyEmployer {
        require(employee != address(0) && employee != address(this), "Invalid employee");
        euint64 salary = FHE.fromExternal(input, proof);
        salaries[employee] = salary;
        _share(salary, employee);
    }

    function deactivate(address employee) external onlyEmployer {
        salaries[employee] = euint64.wrap(0);
    }

    function pay(address employee, uint32 period, externalEuint64 input, bytes calldata proof)
        external onlyEmployer nonReentrant {
        euint64 salary = salaries[employee];
        require(FHE.isInitialized(salary), "Inactive");
        euint64 bonus = FHE.fromExternal(input, proof);
        bonuses[employee][period] = bonus;
        _share(bonus, employee);
        // On overflow the result is encrypted zero. Check valid before marking paid.
        (ebool ok, euint64 due) = FHESafeMath.tryAdd(salary, bonus);
        valid[employee][period] = ok;
        FHE.allowThis(ok);
        FHE.allow(ok, employer);
        FHE.allow(ok, employee);
        _start(employee, period, due);
    }
}
