"use client";

import Link from "next/link";
import { useState } from "react";
import { parseUnits, formatUnits, type Address } from "viem";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { bills, useNames, ZERO } from "@/lib/coins";
import { short } from "@/lib/format";
import { explain, useMounted, useNow, useReadyWallet } from "@/lib/hooks";
import { HYPE, afterFee, amountText, isOpen, left, same, status, toBill, toneClass, useTokenMeta, type Bill, type Payment, type TokenMeta } from "@/lib/bills";
import { Note, dateText, until, useSend, type Msg } from "./send";

/** One bill: what it's for, how much, its status, paying it, its receipts, and cancelling it. */
export function BillView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const now = useNow();
  const mounted = useMounted();
  const q = useReadContract({ ...bills, functionName: "getBill", args: [id], query: { enabled: IS_LIVE, refetchInterval: 15_000 } });
  const b = q.data ? toBill(q.data as Parameters<typeof toBill>[0]) : undefined;
  const names = useNames(b ? [b.creator, b.payee, b.payer] : []);
  const meta = useTokenMeta(b ? [b.token] : []);
  // Lives here so its message stays on screen after cancelling removes the box it came from.
  const cancel = useSend();
  const pay = useSend();
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Bills appear here once the contract is live.</p>;
  if (q.isLoading) return <p className="panel p-5 text-[14px] text-muted">Loading bill #{id.toString()}…</p>;
  if (!b) return <p className="panel p-5 text-[14px] text-soft">There&apos;s no bill #{id.toString()}.</p>;
  const who = (w: Address) => (names(w) ?? short(w)) + (same(w, address) ? " (you)" : "");
  const m = meta(b.token);
  const st = status(b, mounted ? now : 0);
  const canManage = isOpen(b) && (same(address, b.creator) || same(address, b.payee));

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Bill #{b.id.toString()}</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{b.memo}</h1>
            <p className="num mt-1 text-[12px] text-muted">
              from{" "}
              <Link href={`/wallet/${b.creator}`} className="text-soft hover:text-sea">
                {who(b.creator)}
              </Link>{" "}
              · {mounted ? dateText(b.createdAt) : ""}
            </p>
          </div>
          <span className={`chip ${toneClass[st.tone]}`}>
            <span className="dot !h-1.5 !w-1.5" />
            {st.text}
          </span>
        </div>
        <div className="mt-4 border border-gold/40 bg-panel-2 px-3.5 py-3">
          <span className="label block">Amount</span>
          <p className="num mt-1 text-[28px] font-semibold text-gold sm:text-[36px]">
            {amountText(b.amount, m.decimals)} <span className="text-[18px] text-soft sm:text-[22px]">{m.symbol}</span>
          </p>
          {b.paid > 0n && !b.paidAt && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full bg-line">
                <div className="h-1.5 bg-gold" style={{ width: `${Number((b.paid * 1000n) / b.amount) / 10}%` }} />
              </div>
              <p className="num text-[12px] text-muted">
                {amountText(b.paid, m.decimals)} paid · {amountText(left(b), m.decimals)} left
              </p>
            </div>
          )}
          {b.token !== HYPE && (
            <p className="num mt-1 break-all text-[11.5px] text-muted">
              coin <a href={`${ELYSIUM.explorer}/address/${b.token}`} target="_blank" rel="noreferrer" className="hover:text-sea">{b.token}</a>
            </p>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-4">
          <Fact label="Paid to" value={who(b.payee)} href={`/wallet/${b.payee}`} />
          <Fact label="Who can pay" value={b.payer === ZERO ? "Anyone with the link" : who(b.payer)} href={b.payer === ZERO ? undefined : `/wallet/${b.payer}`} />
          <Fact label="Due" value={!b.due ? "No due date" : mounted ? `${dateText(b.due)}${isOpen(b) ? ` (${until(b.due, now)})` : ""}` : "…"} accent={st.tone === "amber"} />
          <Fact label="Payment" value={`${b.parts ? "Parts allowed" : "In full"} · fee ${b.token === HYPE ? `${b.feeBps / 100}%` : "none"}`} />
        </div>
        <ShareBox id={b.id} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Payments b={b} m={m} who={who} />
        <div className="space-y-4">
          {isOpen(b) ? <PayBox b={b} m={m} who={who} pay={pay} /> : <Closed b={b} m={m} mounted={mounted} msg={pay.msg} />}
          {canManage ? (
            <CancelBox b={b} cancel={cancel} />
          ) : (
            cancel.msg && (
              <div className="panel p-4 sm:p-5">
                <Note msg={cancel.msg} />
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, href, accent }: { label: string; value: string; href?: string; accent?: boolean }) {
  const cls = `num mt-1 block truncate text-[13.5px] ${accent ? "text-amber" : "text-soft"}`;
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3 py-2.5">
      <span className="label block truncate">{label}</span>
      {href ? (
        <Link href={href} className={`${cls} hover:text-sea`}>
          {value}
        </Link>
      ) : (
        <span className={cls}>{value}</span>
      )}
    </div>
  );
}

/** The bill's link, to send to whoever pays it. */
function ShareBox({ id }: { id: bigint }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard
      .writeText(`${window.location.origin}/bill/${id}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <span className="text-[13px] text-soft">Send this page&apos;s link to whoever pays. They connect a wallet and pay in one click.</span>
      <button type="button" onClick={() => void copy()} className="btn h-9">
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

/** Paying: the whole bill, or a part of it when parts are allowed. Coins are approved first. */
function PayBox({ b, m, who, pay }: { b: Bill; m: TokenMeta; who: (w: Address) => string; pay: ReturnType<typeof useSend> }) {
  const { address } = useAccount();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);
  const rest = left(b);
  const [partIn, setPartIn] = useState("");
  const approve = useSend();
  const isHype = b.token === HYPE;
  let part = rest;
  if (b.parts && partIn.trim()) {
    try {
      part = parseUnits(partIn.trim().replace(/,/g, ""), m.decimals);
    } catch {
      part = 0n;
    }
  }
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address && isHype } }).data?.value;
  const coinQ = useReadContract({ address: b.token, abi: erc20Abi, functionName: "balanceOf", args: [address ?? ZERO], chainId: ELYSIUM.id, query: { enabled: !!address && !isHype } });
  const allowQ = useReadContract({
    address: b.token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [address ?? ZERO, SITE.addresses.bills as Address],
    chainId: ELYSIUM.id,
    query: { enabled: !!address && !isHype },
  });
  const balance = isHype ? hype : (coinQ.data as bigint | undefined);
  const allowance = (allowQ.data as bigint | undefined) ?? 0n;
  const notYou = b.payer !== ZERO && !!address && !same(address, b.payer);
  const problem = notYou
    ? `Only ${who(b.payer)} can pay this bill.`
    : part <= 0n
      ? "Enter how much to pay."
      : part > rest
        ? `That's more than the ${amountText(rest, m.decimals)} left.`
        : address && balance != null && balance < part
          ? `Your wallet has ${amountText(balance, m.decimals)} ${m.symbol}.`
          : null;
  const needsApproval = !isHype && !!address && allowance < part;

  const doPay = () =>
    pay.run(
      (w) => w({ ...bills, functionName: "pay", args: [b.id, part], value: isHype ? part : undefined }),
      part === rest ? "Paid. The bill is settled." : `Paid ${amountText(part, m.decimals)} ${m.symbol}.`,
    );
  const doApprove = () =>
    approve.run((w) => w({ address: b.token, abi: erc20Abi, functionName: "approve", args: [SITE.addresses.bills as Address, part], chainId: ELYSIUM.id }), `${m.symbol} approved. Now pay.`);

  return (
    <div className="panel space-y-3 border-gold/40 p-4 sm:p-5">
      <span className="label block !text-gold">Pay this bill</span>
      {b.parts ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              value={partIn}
              onChange={(e) => setPartIn(e.target.value)}
              placeholder={formatUnits(rest, m.decimals)}
              inputMode="decimal"
              aria-label="pay amount"
              className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
            />
            <span className="num w-20 flex-none truncate text-[13px] text-soft">{m.symbol}</span>
          </div>
          <p className="text-[12px] text-muted">Leave it empty to pay everything that&apos;s left. Parts are allowed on this bill.</p>
        </div>
      ) : (
        <p className="num text-[20px] text-text">
          {amountText(rest, m.decimals)} {m.symbol}
        </p>
      )}
      <p className="text-[12px] text-muted">
        It goes straight to {who(b.payee)}
        {isHype && b.feeBps ? ` (${amountText(afterFee(part > 0n ? part : rest, b.token, b.feeBps), m.decimals)} HYPE after the ${b.feeBps / 100}% fee)` : ""}. Payments can&apos;t be undone.
      </p>
      {!address ? (
        <button type="button" onClick={() => void ensure().catch((e) => setConnectErr(explain(e)))} className="btn btn-gold h-11 w-full">
          Connect wallet to pay
        </button>
      ) : needsApproval && !problem ? (
        <button type="button" onClick={() => void doApprove()} disabled={!!approve.busy} className="btn btn-gold h-11 w-full">
          {approve.busy ?? `Approve ${amountText(part, m.decimals)} ${m.symbol}`}
        </button>
      ) : (
        <button type="button" onClick={() => void doPay()} disabled={!!problem || !!pay.busy} className="btn btn-gold h-11 w-full">
          {pay.busy ?? `Pay ${part > 0n ? amountText(part, m.decimals) : ""} ${m.symbol}`}
        </button>
      )}
      {problem && !pay.busy && <p className="text-[12px] text-muted">{problem}</p>}
      {connectErr && <p className="text-[12px] text-amber">{connectErr}</p>}
      <Note msg={approve.msg} />
      <Note msg={pay.msg} />
    </div>
  );
}

/** A paid or cancelled bill. */
function Closed({ b, m, mounted, msg }: { b: Bill; m: TokenMeta; mounted: boolean; msg: Msg }) {
  return (
    <div className={`panel space-y-2 p-4 sm:p-5 ${b.paidAt ? "border-gold/40" : ""}`}>
      <span className={`label block ${b.paidAt ? "!text-gold" : ""}`}>{b.paidAt ? "Paid in full" : "Cancelled"}</span>
      <p className="text-[13.5px] text-soft">
        {b.paidAt
          ? `${amountText(b.amount, m.decimals)} ${m.symbol} paid${mounted ? ` on ${dateText(b.paidAt)}` : ""}. This page is the receipt.`
          : b.paid > 0n
            ? `Cancelled after ${amountText(b.paid, m.decimals)} ${m.symbol} was paid. What was paid stays paid; nothing more can be paid.`
            : "Cancelled before anything was paid. It can't be paid any more."}
      </p>
      <Note msg={msg} />
    </div>
  );
}

/** Every payment toward the bill: who, how much, when. */
function Payments({ b, m, who }: { b: Bill; m: TokenMeta; who: (w: Address) => string }) {
  const mounted = useMounted();
  const q = useReadContract({
    ...bills,
    functionName: "getPayments",
    args: [b.id, 0n, BigInt(SITE.paymentsShown)],
    query: { enabled: b.payments > 0, refetchInterval: 15_000 },
  });
  const list = (q.data as readonly Payment[] | undefined) ?? [];
  return (
    <div className="panel space-y-3 self-start p-4 sm:p-5">
      <span className="label block">Payments</span>
      {!b.payments ? (
        <p className="text-[13px] text-muted">Nothing paid yet.</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {list.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="min-w-0">
                <Link href={`/wallet/${p.from}`} className="num block truncate text-[12.5px] text-soft hover:text-sea">
                  {who(p.from)}
                </Link>
                <span className="num block text-[11.5px] text-muted">{mounted ? dateText(Number(p.at)) : ""}</span>
              </span>
              <span className="num text-[13px] text-gold">
                {amountText(p.amount, m.decimals)} {m.symbol}
              </span>
            </div>
          ))}
        </div>
      )}
      {b.payments > SITE.paymentsShown && <p className="text-[12px] text-muted">Showing the first {SITE.paymentsShown} of {b.payments} payments.</p>}
    </div>
  );
}

/** The creator or payee can cancel a bill that isn't fully paid. */
function CancelBox({ b, cancel }: { b: Bill; cancel: ReturnType<typeof useSend> }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="panel space-y-2 p-4 sm:p-5">
      <span className="label block">Your bill</span>
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} disabled={!!cancel.busy} className="btn h-10 w-full">
          Cancel the bill
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-[12.5px] text-amber">Nobody will be able to pay it any more. {b.paid > 0n ? "What was already paid stays paid." : ""}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void cancel.run((w) => w({ ...bills, functionName: "cancel", args: [b.id] }), "Bill cancelled.").then(() => setSure(false))}
              disabled={!!cancel.busy}
              className="btn h-10 flex-1 border-amber/60 text-amber"
            >
              {cancel.busy ?? "Yes, cancel it"}
            </button>
            <button type="button" onClick={() => setSure(false)} className="btn h-10">
              Back
            </button>
          </div>
        </div>
      )}
      <Note msg={cancel.msg} />
    </div>
  );
}
