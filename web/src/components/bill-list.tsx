"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { useNames, ZERO } from "@/lib/coins";
import { short } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks";
import { allIds, amountText, isOpen, left, same, status, toneClass, useBills, useTokenMeta, useWalletIds, type Bill } from "@/lib/bills";
import { dateText } from "./send";
import { Section } from "./ui";

/** Bills as rows: what for, amount, who, due, status. `side` picks which wallet each row names. */
function BillRows({ list, empty, side }: { list: Bill[]; empty: string; side: "payer" | "payee" }) {
  const names = useNames(list.flatMap((b) => [b.payee, b.payer]));
  const meta = useTokenMeta(list.map((b) => b.token));
  const now = useNow();
  const mounted = useMounted();
  if (!list.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((b) => {
        const m = meta(b.token);
        const st = status(b, mounted ? now : 0);
        const w = side === "payer" ? b.payer : b.payee;
        const whoText = side === "payer" ? (w === ZERO ? "anyone" : (names(w) ?? short(w))) : (names(w) ?? short(w));
        return (
          <Link key={b.id.toString()} href={`/bill/${b.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] text-text">
                <span className="num text-[12px] text-dim">#{b.id.toString()} </span>
                {b.memo}
              </span>
              <span className="num block text-[11.5px] text-muted">
                {side === "payer" ? "billed to" : "pay to"} {whoText}
                {b.due && mounted ? ` · due ${dateText(b.due)}` : ""}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="num text-[13px] text-text">
                {amountText(isOpen(b) && b.paid > 0n ? left(b) : b.amount, m.decimals)} {m.symbol}
                {isOpen(b) && b.paid > 0n ? <span className="text-muted"> left</span> : null}
              </span>
              <span className={`chip ${toneClass[st.tone]}`}>{st.text}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** The connected wallet's bills: to pay, sent, and paid. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  const off = !IS_LIVE ? "This fills in once the contract is live." : !address ? "Connect your wallet to see your bills." : null;
  return (
    <Section id="mine" index={index} title="Your bills">
      {off ? <p className="text-[13px] text-muted">{off}</p> : <WalletBills wallet={address!} you />}
    </Section>
  );
}

/** Any wallet's bills, in three groups. */
export function WalletBills({ wallet, you = false }: { wallet: Address; you?: boolean }) {
  const ids = useWalletIds(wallet);
  const { list, loading } = useBills(allIds(ids.made, ids.payTo, ids.billedTo, ids.paid));
  if (!IS_LIVE) return <p className="text-[13px] text-muted">Bills appear here once the contract is live.</p>;
  if (ids.loading || loading) return <p className="text-[13px] text-muted">Loading…</p>;
  const has = (l: readonly bigint[]) => (b: Bill) => l.includes(b.id);
  const toPay = list.filter((b) => has(ids.billedTo)(b) && isOpen(b));
  const sent = list.filter((b) => same(b.creator, wallet) || same(b.payee, wallet));
  const paid = list.filter(has(ids.paid));
  const groups: [string, Bill[], string, "payer" | "payee"][] = [
    [you ? "To pay" : "Billed to it, unpaid", toPay, you ? "Nothing to pay. Bills that name your wallet as the payer show up here." : "None.", "payee"],
    [you ? "Sent: bills paid to you" : "Bills paid to it", sent, you ? "You haven't made a bill yet." : "None.", "payer"],
    [you ? "Paid by you" : "Paid by it", paid, "None yet.", "payee"],
  ];
  return (
    <div className="space-y-5">
      {groups.map(([title, l, empty, side]) => (
        <div key={title}>
          <span className="label mb-2 block">
            {title}
            {l.length ? ` · ${l.length}` : ""}
          </span>
          <BillRows list={l} empty={empty} side={side} />
        </div>
      ))}
    </div>
  );
}
