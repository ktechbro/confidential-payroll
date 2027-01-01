// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

abstract contract Settlement is ZamaEthereumConfig, ReentrancyGuard {
    IERC7984 public immutable token;
    address public immutable employer = msg.sender;
    struct Receipt {
        bool started;
        euint64 due;
        euint64 remaining;
    }
    mapping(address => mapping(uint32 => Receipt)) public receipts;
    event Attempt(address indexed employee, uint32 indexed period, euint64 transferred);

    constructor(IERC7984 asset) {
        token = asset;
    }

    modifier onlyEmployer() {
        require(msg.sender == employer, "Employer only");
        _;
    }

    function _share(euint64 amount, address employee) internal {
        FHE.allowThis(amount);
        FHE.allow(amount, employee);
        FHE.allow(amount, employer);
    }

    function _start(address employee, uint32 period, euint64 due) internal {
        require(employee != address(0) && employee != address(this), "Invalid employee");
        require(period / 100 >= 1970 && period / 100 <= 9999 &&
            period % 100 >= 1 && period % 100 <= 12, "Use YYYYMM");
        Receipt storage r = receipts[employee][period];
        require(!r.started, "Already started");
        r.started = true;
        r.due = due;
        _share(due, employee);
        _send(employee, period, r, due);
    }

    // Retry only a snapshotted debt. A completed payment sends encrypted zero.
    function retry(address employee, uint32 period) external onlyEmployer nonReentrant {
        Receipt storage r = receipts[employee][period];
        require(r.started, "Unknown payment");
        _send(employee, period, r, r.remaining);
    }

    function _send(address employee, uint32 period, Receipt storage r, euint64 amount) private {
        FHE.allowTransient(amount, address(token));
        euint64 moved = token.confidentialTransfer(employee, amount);
        r.remaining = FHE.sub(amount, moved);
        _share(r.remaining, employee);
        emit Attempt(employee, period, moved);
    }
}
