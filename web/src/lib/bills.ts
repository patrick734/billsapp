"use client";

import { formatUnits, type Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi, erc20Abi } from "./abis";
import { bills, ZERO } from "./coins";

export const HYPE = ZERO;
export const BPS = 10_000;

export type Bill = {
  id: bigint;
  creator: Address;
  payee: Address;
  payer: Address; // ZERO = anyone
  token: Address; // ZERO = HYPE
  amount: bigint;
  paid: bigint;
  createdAt: number;
  due: number; // 0 = none
  paidAt: number; // 0 = not paid in full
  feeBps: number;
  parts: boolean;
  cancelled: boolean;
  memo: string;
  payments: number;
};

export type Payment = { from: Address; amount: bigint; at: number };

type RawView = {
  id: bigint;
  bill: Omit<Bill, "id" | "payments" | "createdAt" | "due" | "paidAt" | "feeBps"> & { createdAt: number; due: number; paidAt: number; feeBps: number };
  payments: bigint;
};

export const toBill = (r: RawView): Bill => ({
  ...r.bill,
  id: r.id,
  createdAt: Number(r.bill.createdAt),
  due: Number(r.bill.due),
  paidAt: Number(r.bill.paidAt),
  feeBps: Number(r.bill.feeBps),
  payments: Number(r.payments),
});

export const left = (b: Bill) => b.amount - b.paid;
export const isOpen = (b: Bill) => !b.cancelled && b.paidAt === 0;
export const overdue = (b: Bill, now: number) => isOpen(b) && b.due !== 0 && now > b.due;

/** Where a bill stands, in words and a colour: "gold" paid, "sea" open, "amber" needs attention, "dim" closed. */
export function status(b: Bill, now: number): { text: string; tone: "gold" | "sea" | "amber" | "dim" } {
  if (b.paidAt) return { text: "Paid", tone: "gold" };
  if (b.cancelled) return { text: b.paid > 0n ? "Cancelled · part paid" : "Cancelled", tone: "dim" };
  if (overdue(b, now)) return { text: b.paid > 0n ? "Part paid · overdue" : "Overdue", tone: "amber" };
  return { text: b.paid > 0n ? "Part paid" : "Open", tone: "sea" };
}

export const toneClass = { gold: "border-gold/60 text-gold", sea: "border-sea/50 text-sea", amber: "border-amber/60 text-amber", dim: "text-muted" } as const;

/** An amount in a coin's own decimals, kept short. */
export function amountText(v: bigint, decimals = 18) {
  const x = Number(formatUnits(v, decimals));
  return x.toLocaleString("en-US", { maximumFractionDigits: x >= 1000 ? 2 : x >= 1 ? 4 : 6 });
}

/** What the payee receives from a payment of `v` after the fee (HYPE only). */
export const afterFee = (v: bigint, token: Address, feeBps: number) => (token === HYPE ? v - (v * BigInt(feeBps)) / BigInt(BPS) : v);

export function useBills(ids: readonly bigint[]) {
  const q = useReadContract({ ...bills, functionName: "getBills", args: [ids], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  const list = ((q.data as readonly RawView[] | undefined) ?? []).map(toBill);
  return { list, loading: q.isLoading && ids.length > 0 };
}

/** A wallet's bills, newest first: ones it made, ones paid to it that others made, ones billed to it, ones it paid. */
export function useWalletIds(wallet?: Address) {
  const fns = ["createdBy", "payTo", "billedTo", "paidBy"] as const;
  const q = useReadContracts({
    contracts: fns.map((functionName) => ({ ...bills, functionName, args: [wallet ?? ZERO] as const })),
    query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 },
  });
  const ids = (i: number) => ((q.data?.[i]?.result as readonly bigint[] | undefined) ?? []).slice().reverse();
  return { made: ids(0), payTo: ids(1), billedTo: ids(2), paid: ids(3), loading: q.isLoading };
}

/** Every id in the lists, once, newest first. */
export const allIds = (...lists: (readonly bigint[])[]) => [...new Set(lists.flat().map(String))].map(BigInt).sort((a, b) => (a > b ? -1 : 1));

export type TokenMeta = { symbol: string; decimals: number; ok: boolean };

/** Ticker and decimals for each coin (HYPE for the zero address). `ok` is false until the coin answers as a token. */
export function useTokenMeta(tokens: readonly Address[]) {
  const list = [...new Set(tokens.map((t) => t.toLowerCase()))].filter((t) => t !== HYPE) as Address[];
  const q = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((address) => [
      { address, abi: erc20Abi, functionName: "symbol" as const, chainId: ELYSIUM.id },
      { address, abi: erc20Abi, functionName: "decimals" as const, chainId: ELYSIUM.id },
    ]),
    query: { enabled: list.length > 0, staleTime: 300_000 },
  });
  return (t: Address): TokenMeta => {
    if (t === HYPE) return { symbol: "HYPE", decimals: 18, ok: true };
    const i = list.indexOf(t.toLowerCase() as Address);
    const sym = q.data?.[2 * i]?.result as string | undefined;
    const dec = q.data?.[2 * i + 1]?.result as number | undefined;
    return { symbol: sym ? `$${sym}` : `${t.slice(0, 6)}…`, decimals: dec ?? 18, ok: sym != null && dec != null };
  };
}

const ELY = /^[a-z0-9-]+\.ely$/i;
const HEX = /^0x[0-9a-fA-F]{40}$/;

/** A wallet typed as 0x… or name.ely. Undefined until it resolves. */
export function useWalletInput(text: string) {
  const t = text.trim();
  const label = ELY.test(t) ? t.slice(0, -4).toLowerCase() : null;
  const q = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const r = q.data as Address | undefined;
  const address = HEX.test(t) ? (t as Address) : label && r && r !== ZERO ? r : undefined;
  const looking = !!label && q.isLoading;
  return { address, looking, unknown: !!t && !looking && !address };
}

export const textBytes = (s: string) => new TextEncoder().encode(s).length;
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
