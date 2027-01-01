import { DatabaseSync } from "node:sqlite";
import { getAddress, type Address } from "viem";

// Employer-side data only. SQLite integers are signed, so use decimal text
// for lossless storage throughout the token's unsigned 64-bit range.
export class Ledger {
  private db: DatabaseSync;
  constructor(path = ":memory:") {
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS wages (
      employee TEXT NOT NULL, period INTEGER NOT NULL,
      salary TEXT NOT NULL, bonus TEXT NOT NULL,
      PRIMARY KEY(employee, period)
    ) STRICT`);
  }
  record(employee: Address, period: number, salary: bigint, bonus: bigint) {
    if (salary < 0n || bonus < 0n || salary + bonus >= 2n ** 64n)
      throw RangeError("Invalid compensation");
    if (
      !Number.isInteger(period) ||
      period < 197001 ||
      period > 999912 ||
      period % 100 < 1 ||
      period % 100 > 12
    )
      throw RangeError("Use YYYYMM");
    this.db
      .prepare("INSERT INTO wages VALUES (?,?,?,?)")
      .run(getAddress(employee), period, String(salary), String(bonus));
  }
  total(employee: Address, period: number) {
    const row = this.db
      .prepare("SELECT salary, bonus FROM wages WHERE employee=? AND period=?")
      .get(getAddress(employee), period);
    if (!row) throw Error("No payroll record");
    const salary = BigInt(String(row.salary)),
      bonus = BigInt(String(row.bonus));
    if (salary < 0n || bonus < 0n || salary + bonus >= 2n ** 64n)
      throw RangeError("Invalid compensation");
    return salary + bonus;
  }
  close() {
    this.db.close();
  }
}
