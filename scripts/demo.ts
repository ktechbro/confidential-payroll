import assert from "node:assert/strict";
import { formatUnits } from "viem";
import { setup, unit } from "./local.ts";
import { Ledger } from "./ledger.ts";

const mode = process.argv[2] ?? "both";
if (!["A", "B", "both"].includes(mode)) throw Error("Specify A, B or both");
for (const option of ["A", "B"]) {
  if (mode !== "both" && mode !== option) continue;
  const {
    employer,
    alice,
    bob,
    charlie,
    payroll,
    settlement,
    settle,
    salary,
    pay,
    valid,
    fund,
    read,
    balance,
  } = await setup();
  const onchain = option === "A";
  const treasury = onchain ? payroll : settlement;
  const db = onchain ? undefined : new Ledger();
  const period = 202701;
  console.log(
    onchain ? "A • On-chain salary and bonus" : "B • SQLite salary and bonus",
  );
  await fund(50000n * unit, treasury.address);
  let total = 0n;
  for (const [name, who, base, bonus] of [
    ["Alice", alice, 5000n, 500n],
    ["Bob", bob, 7000n, 1000n],
    ["Charlie", charlie, 4000n, 200n],
  ] as const) {
    if (db) {
      db.record(who, period, base * unit, bonus * unit);
      await settle(db, who, period);
    } else {
      await salary(who, base * unit);
      await pay(who, period, bonus * unit);
      assert(await valid(who, period));
    }
    const [, due, remaining] = await treasury.read.receipts([who, period]);
    const paid =
      (await read(due, employer, treasury.address)) -
      (await read(remaining, employer, treasury.address));
    assert.equal(paid, (base + bonus) * unit);
    assert.equal(await balance(who), paid);
    total += paid;
    console.log(name, "verified", formatUnits(paid, 6), "cTEST");
  }
  db?.close();
  assert.equal(total, 17700n * unit);
  console.log("Employer reconciled", formatUnits(total, 6), "cTEST");
}
