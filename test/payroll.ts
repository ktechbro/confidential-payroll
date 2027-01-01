import { test } from "node:test";
import assert from "node:assert/strict";
import { setup } from "../scripts/local.ts";
const jan = 202701;

test("A: salary and payment access, monthly bonus and deactivation", async () => {
  const {
    alice,
    bob,
    employer,
    auth,
    payroll,
    token,
    fund,
    read,
    salary,
    pay,
    balance,
    fhevm,
    valid,
    encrypt,
    mine,
  } = await setup();
  await fund(20000n);
  await salary(alice, 5000n);
  const handle = await payroll.read.salaries([alice]);
  assert.equal(await read(handle, alice), 5000n);
  assert.equal(await read(handle, employer), 5000n);
  await assert.rejects(read(handle, bob));
  await assert.rejects(fhevm.helpers.decryptPublicUint64({ euint64: handle }));
  await assert.rejects(
    payroll.write.setSalary([alice, ...(await encrypt(1n))], { account: bob }),
    /Employer only/,
  );
  await assert.rejects(
    payroll.write.setSalary(
      [alice, ...(await encrypt(1n, payroll.address, bob))],
      auth,
    ),
  );
  await pay(alice, jan, 500n);
  assert.equal(await valid(alice, jan), true);
  assert.equal(await balance(alice), 5500n);
  await assert.rejects(
    read(await token.read.confidentialBalanceOf([alice]), bob, token.address),
  );
  await assert.rejects(pay(alice, jan, 500n), /Already started/);
  await pay(alice, 202702, 0n);
  assert.equal(await balance(alice), 10500n);
  await mine(payroll.write.deactivate([alice], auth));
  await assert.rejects(pay(alice, 202703, 0n), /Inactive/);
});

test("A: retry settles original debt exactly once", async () => {
  const { alice, auth, payroll, fund, read, salary, pay, balance, mine } =
    await setup();
  await fund(1n);
  await salary(alice, 100n);
  await pay(alice, jan, 10n);
  const debt = async () =>
    read((await payroll.read.receipts([alice, jan]))[2], alice);
  assert.equal(await debt(), 110n);
  await salary(alice, 500n);
  await fund(1000n);
  for (let i = 0; i < 2; i++)
    await mine(payroll.write.retry([alice, jan], auth));
  assert.equal(await debt(), 0n);
  assert.equal(await balance(alice), 110n);
});

test("A: overflow produces invalid receipt and zero transfer", async () => {
  const { alice, salary, fund, pay, balance, valid } = await setup();
  await fund(100n);
  await salary(alice, 2n ** 64n - 1n);
  await pay(alice, jan, 5n);
  assert.equal(await valid(alice, jan), false);
  assert.equal(await balance(alice), 0n);
});

import { Ledger } from "../scripts/ledger.ts";

test("B: SQLite computes totals, validates bounds and rejects duplicate rows", async (t) => {
  const db = new Ledger();
  t.after(() => db.close());
  const { alice } = await setup();
  assert.throws(() => db.record(alice, jan, -1n, 0n));
  assert.throws(() => db.record(alice, jan, 2n ** 64n - 1n, 1n));
  assert.throws(() => db.record(alice, 202713, 1n, 0n));
  db.record(alice, jan, 2n ** 63n, 1n);
  assert.equal(db.total(alice, jan), 2n ** 63n + 1n);
  assert.throws(() => db.record(alice, jan, 1n, 0n));
  assert.throws(() => db.total(alice, 202702));
});

test("B: only employer submits totals, private receipts and retry after funding", async (t) => {
  const db = new Ledger();
  t.after(() => db.close());
  const {
    alice,
    bob,
    settlement,
    settle,
    fund,
    balance,
    read,
    auth,
    encrypt,
    mine,
  } = await setup();
  db.record(alice, jan, 7000n, 1000n);
  await fund(100n, settlement.address);
  await assert.rejects(
    settlement.write.pay(
      [alice, jan, ...(await encrypt(1n, settlement.address, bob))],
      { account: bob },
    ),
    /Employer only/,
  );
  await assert.rejects(
    settlement.write.pay([alice, jan, ...(await encrypt(1n))], auth),
  );
  await settle(db, alice, jan);
  const [, due, remaining] = await settlement.read.receipts([alice, jan]);
  assert.equal(await read(due, alice, settlement.address), 8000n);
  assert.equal(await read(remaining, alice, settlement.address), 8000n);
  await assert.rejects(read(due, bob, settlement.address));
  await assert.rejects(settle(db, alice, jan), /Already started/);
  await fund(20000n, settlement.address);
  await assert.rejects(
    settlement.write.retry([alice, jan], { account: bob }),
    /Employer only/,
  );
  for (let i = 0; i < 2; i++)
    await mine(settlement.write.retry([alice, jan], auth));
  assert.equal(await balance(alice), 8000n);
});
