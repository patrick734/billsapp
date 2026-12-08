"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAddress, parseEventLogs, parseUnits, type Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { billsAbi } from "@/lib/abis";
import { bills, ZERO } from "@/lib/coins";
import { explain, useReadyWallet } from "@/lib/hooks";
import { HYPE, afterFee, amountText, same, textBytes, useTokenMeta, useWalletInput } from "@/lib/bills";
import { Note, chip, useSend } from "./send";

const input = "h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60";

/** Parses a typed amount in a coin's decimals; undefined if it isn't a positive number that fits. */
function toUnits(text: string, decimals: number) {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  try {
    const v = parseUnits(t, decimals);
    return v > 0n && v < 2n ** 128n ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Make a bill: what it's for, how much of which coin, who gets paid, who pays, when it's due. */
export function BillForm() {
  const router = useRouter();
  const { address } = useAccount();
  const [memo, setMemo] = useState("");
  const [amountIn, setAmountIn] = useState("");
  const [coinMode, setCoinMode] = useState<"hype" | "coin">("hype");
  const [coinIn, setCoinIn] = useState("");
  const [toOther, setToOther] = useState(false);
  const [payeeIn, setPayeeIn] = useState("");
  const [oneWallet, setOneWallet] = useState(false);
  const [payerIn, setPayerIn] = useState("");
  const [dueDays, setDueDays] = useState<number>(SITE.bill.defaultDueDays);
  const [parts, setParts] = useState(false);
  const feeBps = Number((useReadContract({ ...bills, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 0);
  const { busy, msg, run } = useSend();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);

  const token: Address | undefined = coinMode === "hype" ? HYPE : isAddress(coinIn.trim()) ? (coinIn.trim() as Address) : undefined;
  const meta = useTokenMeta(token && token !== HYPE ? [token] : []);
  const m = token ? meta(token) : undefined;
  const amount = m?.ok ? toUnits(amountIn, m.decimals) : undefined;
  const payeeOther = useWalletInput(toOther ? payeeIn : "");
  const payee = toOther ? payeeOther.address : address;
  const payerW = useWalletInput(oneWallet ? payerIn : "");
  const payer = oneWallet ? payerW.address : ZERO;

  const problem = !IS_LIVE
    ? "Bills isn't live yet."
    : !memo.trim()
      ? "Say what the bill is for."
      : textBytes(memo.trim()) > SITE.bill.maxMemo
        ? `Keep what it's for to ${SITE.bill.maxMemo} characters.`
        : coinMode === "coin" && !token
          ? "Paste the coin's address."
          : !m?.ok
            ? "That address isn't a coin on Elysium."
            : !amount
              ? "Enter the amount."
              : toOther && !payee
                ? payeeOther.looking
                  ? "Looking up the wallet…"
                  : "Enter the wallet to be paid."
                : oneWallet && !payer
                  ? payerW.looking
                    ? "Looking up the wallet…"
                    : "Enter the wallet that should pay."
                  : oneWallet && payee && same(payer, payee)
                    ? "The wallet paying can't be the one being paid."
                    : !toOther && !address
                      ? "Connect the wallet to be paid."
                      : null;

  const make = () =>
    run((w) => {
      const due = dueDays ? Math.floor(Date.now() / 1000) + dueDays * 86_400 : 0;
      return w({ ...bills, functionName: "create", args: [payee!, payer!, token!, amount!, due, parts, memo.trim()] });
    }, "Your bill is ready. Opening it…").then((r) => {
      if (!r) return;
      const ev = parseEventLogs({ abi: billsAbi, logs: r.logs, eventName: "BillCreated" })[0];
      if (ev) router.push(`/bill/${ev.args.id}`);
    });

  // "My wallet" needs a connected wallet before the bill can be made.
  const needsWallet = !toOther && !address;
  const connect = async () => {
    try {
      await ensure();
    } catch (e) {
      setConnectErr(explain(e));
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="label block">What it&apos;s for</span>
        <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="e.g. Logo design, March rent, Tickets for Saturday" aria-label="what for" className={`mt-1.5 ${input}`} />
      </div>

      <div className="space-y-1.5">
        <span className="label block">Amount</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setCoinMode("hype")} className={chip(coinMode === "hype")}>
            HYPE
          </button>
          <button type="button" onClick={() => setCoinMode("coin")} className={chip(coinMode === "coin")}>
            Another coin
          </button>
        </div>
        {coinMode === "coin" && (
          <input value={coinIn} onChange={(e) => setCoinIn(e.target.value.trim())} placeholder="0x… coin address" aria-label="coin" spellCheck={false} className={`num ${input}`} />
        )}
        <div className="flex items-center gap-2">
          <input value={amountIn} onChange={(e) => setAmountIn(e.target.value)} placeholder="0.0" inputMode="decimal" aria-label="amount" className={`num ${input}`} />
          <span className="num w-24 flex-none truncate text-[13px] text-soft">{m?.ok ? m.symbol : "—"}</span>
        </div>
        {amount && token && (
          <p className="text-[12px] text-muted">
            {token === HYPE
              ? `Paid in full, ${amountText(afterFee(amount, token, feeBps))} HYPE reaches the wallet being paid (${feeBps / 100}% fee).`
              : "No fee on coins: the full amount reaches the wallet being paid."}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="label block">Pay it to</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setToOther(false)} className={chip(!toOther)}>
            My wallet
          </button>
          <button type="button" onClick={() => setToOther(true)} className={chip(toOther)}>
            Another address
          </button>
        </div>
        {toOther ? (
          <>
            <input value={payeeIn} onChange={(e) => setPayeeIn(e.target.value.trim())} placeholder="0x… or name.ely" aria-label="payee" spellCheck={false} className={`num ${input}`} />
            <p className="text-[12px] text-muted">For example a Splits address, so a team is paid by its shares. It must be able to receive HYPE on Elysium.</p>
          </>
        ) : (
          <p className="num text-[12px] text-muted">{address ?? "The wallet you connect."}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <span className="label block">Who can pay it</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOneWallet(false)} className={chip(!oneWallet)}>
            Anyone with the link
          </button>
          <button type="button" onClick={() => setOneWallet(true)} className={chip(oneWallet)}>
            One wallet
          </button>
        </div>
        {oneWallet && (
          <input value={payerIn} onChange={(e) => setPayerIn(e.target.value.trim())} placeholder="0x… or name.ely" aria-label="payer" spellCheck={false} className={`num ${input}`} />
        )}
        {oneWallet && <p className="text-[12px] text-muted">It shows up under &quot;To pay&quot; for that wallet.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <span className="label block">Due</span>
          <div className="flex flex-wrap gap-2">
            {SITE.bill.dueDays.map((d) => (
              <button key={d} type="button" onClick={() => setDueDays(d)} className={chip(dueDays === d)}>
                {d ? `${d} days` : "No date"}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="label block">Payment</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setParts(false)} className={chip(!parts)}>
              In full
            </button>
            <button type="button" onClick={() => setParts(true)} className={chip(parts)}>
              Parts allowed
            </button>
          </div>
        </div>
      </div>
      <p className="text-[12px] text-muted">A due date is shown on the bill; late payments still go through.</p>

      {needsWallet ? (
        <button type="button" onClick={() => void connect()} disabled={!!problem && !IS_LIVE} className="btn btn-gold h-11 w-full">
          Connect wallet
        </button>
      ) : (
        <button type="button" onClick={() => void make()} disabled={!!problem || !!busy} className="btn btn-gold h-11 w-full">
          {busy ?? "Make the bill"}
        </button>
      )}
      {problem && !busy && <p className="text-[12px] text-muted">{problem}</p>}
      {connectErr && <p className="text-[12px] text-amber">{connectErr}</p>}
      <Note msg={msg} />
    </div>
  );
}
