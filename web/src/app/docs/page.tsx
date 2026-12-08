import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Bills does",
      body: (
        <p>
          A bill is a payment request on Elysium (chain {ELYSIUM.id}). You say what it&apos;s for and how much, in HYPE or any coin, and get a page to send to whoever pays. They
          connect a wallet and pay in one click; the money goes straight to the wallet you chose, and the bill keeps every payment as a public receipt.
        </p>
      ),
    },
    {
      id: "make",
      title: "Making a bill",
      body: (
        <Bullets
          items={[
            <>
              <b>What it&apos;s for</b>: up to {SITE.bill.maxMemo} characters, shown at the top of the bill. It&apos;s public, so don&apos;t put anything private in it.
            </>,
            <>
              <b>Amount</b>: in HYPE, or in any coin on Elysium (paste its address).
            </>,
            <>
              <b>Pay it to</b>: your own wallet, or any other address, for example a Splits address so a team is paid by its shares. That address must accept HYPE on Elysium,
              or HYPE payments to it fail.
            </>,
            <>
              <b>Who can pay</b>: anyone with the link, or one named wallet. A bill that names a wallet shows up under &quot;To pay&quot; for it, and nobody else can pay it.
            </>,
            <>
              <b>Due date</b> (optional): shown on the bill, which turns &quot;Overdue&quot; after it. Late payments still go through.
            </>,
            <>
              <b>In full or in parts</b>: a bill in full takes one payment of the whole amount; a bill with parts allowed takes any amounts until it&apos;s paid off.
            </>,
          ]}
        />
      ),
    },
    {
      id: "pay",
      title: "Paying and cancelling",
      body: (
        <Bullets
          items={[
            <>HYPE is paid in one transaction. A coin is approved first (for exactly the amount you&apos;re paying), then paid.</>,
            <>A payment goes straight from the payer to the payee. The Bills contract never holds anyone&apos;s money, so there&apos;s nothing to withdraw or claim.</>,
            <>Payments are final. If you paid by mistake, ask the payee to send it back; nobody else can.</>,
            <>The bill&apos;s creator or payee can cancel it before it&apos;s paid in full. What was already paid stays paid, and nothing more can be paid.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The fee is taken only from HYPE payments, out of what the payee receives: 0.5% at launch, never above 2%, and fixed for each bill when it&apos;s made. Coin payments
          carry no fee, and making or cancelling a bill is free. The fee goes to the fee vault, which sends it only to the treasury. The owner of the contracts can change the fee
          for bills made later, and nothing else. ${t} is Bills&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Bills", SITE.addresses.bills],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">create(payee, payer, token, amount, due, parts, memo)</span> returns the bill&apos;s id (<span className="num">payer</span> and{" "}
          <span className="num">token</span> <span className="num">address(0)</span> mean anyone and HYPE; <span className="num">due</span> 0 means none).{" "}
          <span className="num">pay(id, amount)</span> (send the HYPE with it, or approve the coin first), <span className="num">cancel(id)</span>. Reads:{" "}
          <span className="num">getBill(s)</span>, <span className="num">getPayments(id, start, count)</span>, <span className="num">createdBy</span>,{" "}
          <span className="num">payTo</span>, <span className="num">billedTo</span>, <span className="num">paidBy</span>, <span className="num">billCount</span>. Events:{" "}
          <span className="num">BillCreated</span>, <span className="num">Paid</span>, <span className="num">Cancelled</span>. Link straight to{" "}
          <span className="num">/bill/&lt;id&gt;</span> to send someone a bill.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Payment requests: a bill is a link that anyone (or one named wallet) can pay in one click, straight to your wallet, with an on-chain receipt.</p>}
      sections={sections}
    />
  );
}
