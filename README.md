# Confidential payroll

Two runnable Hardhat examples with a six-decimal ERC-7984 test token. Use synthetic data only. The FHEVM mock uses cleartext internally and simulates authorization. The faucet is public and unrestricted.

## Run

From this directory in the current workspace, run the following commands. The launcher uses the auction project's local Node runtime via an ignored symlink. For a standalone checkout install Node 22.24 or compatible with node:sqlite, run npm ci, and allow Hardhat to fetch its compiler on first build. No wallet keys required.

```bash
./run demo -- A
./run demo -- B
./run demo
./run test
./run check
```

Each example starts fresh, funds its own treasury with 50,000 cTEST and pays January 2027. Alice receives 5,500, Bob 8,000 and Charlie 4,200. The script simulates each employee reading their own balance and the employer reconciling 17,700 from payment receipts. The console combines these roles for demonstration only. Node 22 may print an experimental SQLite warning.

## Follow one payment

- A — scripts/local.ts encrypts salary for contracts/OnchainPayroll.sol and calls setSalary. On payday, pay imports a separate encrypted bonus and computes the sum with FHESafeMath.tryAdd. The employee and employer can read their authorized values. Updating or deactivating a salary leaves earlier debts intact. Historical permissions persist. Check the encrypted valid flag before interpreting a receipt. Overflow produces an invalid zero payment and consumes that period. This prototype has no correction workflow for invalid entries.
- B — scripts/ledger.ts records salary and bonus in employer-side SQLite. Scripts use an in-memory database by default. Passing a file path to Ledger persists plaintext rows, so use only synthetic data. The backend computes the total in integer base units and encrypts it for contracts/OffchainPayroll.sol. The contract trusts the employer's calculation. Salary and bonus never enter that contract.
- Both — contracts/Settlement.sol starts one payment per wallet and YYYYMM per deployment. It subtracts the actual ERC-7984 transfer from the amount due. Decrypt remaining to check settlement. After funding a shortfall, call retry with the original employee and period. A retry on a settled receipt transfers zero. Periods are employer-supplied labels, with no scheduler or calendar enforcement. Run only one model per real payroll to avoid double payment across deployments.

Wallet addresses, timing, periods, transaction activity, handles and faucet funding are public. Even encrypted totals can be inferred from external information. No amount is marked for public decryption. The CLI calculates the cross-employee total locally from authorized reads.

## Scope

Local contracts, SQLite ledger, TypeScript scripts and tests only. No web UI, live network verification, real stablecoin, key management, database protection or security audit. Before using real assets, address invalid-payment recovery, treasury administration, authorization and data protection, and validate against the live protocol.
