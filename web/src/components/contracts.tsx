"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts({ index }: { index: string }) {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Bills", a.bills],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Every payment goes straight from the payer to the bill's payee in the same transaction. The Bills contract never holds anyone's money.",
    "A bill that names a payer can only be paid by that wallet. A bill can't be paid beyond its amount, and without parts it can only be paid in full.",
    "Only the bill's creator or payee can cancel it, and only before it's paid in full. What was paid stays paid.",
    "The fee is set when a bill is made (0.5% now, never above 2%) and is taken only from HYPE payments, out of what the payee receives. Coin payments carry no fee.",
    "The team can change only the fee for bills made later. Nobody can change a bill once it's made or move anyone's money, including the Bills team.",
  ];
  return (
    <Section id="contracts" index={index} title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
