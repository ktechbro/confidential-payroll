import type { Ledger } from "./ledger.ts";
import { network, artifacts } from "hardhat";
import {
  createWalletClient,
  custom,
  publicActions,
  getContract,
  type Address,
  type Hex,
} from "viem";
import { hardhat } from "viem/chains";

export const unit = 1_000_000n;
export async function setup() {
  const { provider, fhevm } = await network.connect();
  const client = createWalletClient({
    chain: hardhat,
    transport: custom(provider),
  }).extend(publicActions);
  const [employer, alice, bob, charlie] = await client.getAddresses();
  const auth = { account: employer };
  async function mine(tx: Promise<Hex>) {
    const receipt = await client.waitForTransactionReceipt({ hash: await tx });
    if (receipt.status !== "success") throw Error("Reverted");
    return receipt;
  }
  const t = await artifacts.readArtifact("MockToken");
  const token = getContract({
    client,
    abi: t.abi,
    address: (
      await mine(
        client.deployContract({ ...auth, abi: t.abi, bytecode: t.bytecode }),
      )
    ).contractAddress!,
  });
  const a = await artifacts.readArtifact("OnchainPayroll");
  const payroll = getContract({
    client,
    abi: a.abi,
    address: (
      await mine(
        client.deployContract({
          ...auth,
          abi: a.abi,
          bytecode: a.bytecode,
          args: [token.address],
        }),
      )
    ).contractAddress!,
  });
  const b = await artifacts.readArtifact("OffchainPayroll");
  const settlement = getContract({
    client,
    abi: b.abi,
    address: (
      await mine(
        client.deployContract({
          ...auth,
          abi: b.abi,
          bytecode: b.bytecode,
          args: [token.address],
        }),
      )
    ).contractAddress!,
  });
  const fund = (value: bigint, to = payroll.address) =>
    mine(token.write.fund([to, value], auth));
  async function encrypt(
    value: bigint,
    contractAddress = payroll.address,
    userAddress = employer,
  ) {
    const { externalEuint64, inputProof } = await fhevm.helpers.encryptUint64({
      contractAddress,
      userAddress,
      value,
    });
    return [externalEuint64, inputProof] as const;
  }
  const read = (
    euint64: Hex,
    userAddress: Address,
    contractAddress = payroll.address,
  ) => fhevm.helpers.decryptUint64({ euint64, userAddress, contractAddress });
  const balance = async (who: Address) =>
    read(await token.read.confidentialBalanceOf([who]), who, token.address);
  const salary = async (who: Address, value: bigint) =>
    mine(payroll.write.setSalary([who, ...(await encrypt(value))], auth));
  const pay = async (who: Address, period: number, bonus: bigint) =>
    mine(payroll.write.pay([who, period, ...(await encrypt(bonus))], auth));
  const valid = async (who: Address, period: number) =>
    fhevm.helpers.decryptBool({
      ebool: await payroll.read.valid([who, period]),
      userAddress: employer,
      contractAddress: payroll.address,
    });
  async function settle(db: Ledger, who: Address, period: number) {
    const input = await encrypt(db.total(who, period), settlement.address);
    return mine(settlement.write.pay([who, period, ...input], auth));
  }
  return {
    settle,
    settlement,
    employer,
    alice,
    bob,
    charlie,
    auth,
    token,
    payroll,
    fhevm,
    mine,
    fund,
    encrypt,
    read,
    balance,
    salary,
    pay,
    valid,
  };
}
