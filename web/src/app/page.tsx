import { BillForm } from "@/components/bill-form";
import { Mine } from "@/components/bill-list";
import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Section } from "@/components/ui";

const STEPS = [
  ["Make a bill", "Say what it's for and how much, in HYPE or any coin on Elysium. Pick a due date, who can pay, and whether parts are allowed."],
  ["Send the link", "Each bill has its own page. Send it over chat or email; whoever pays connects a wallet and pays in one click."],
  ["Get paid, keep the receipt", "The money goes straight to your wallet, or to any address you chose, like a Splits address. Every payment stays on the bill as a public receipt."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Payment requests on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Send a bill as a link. <span className="text-gold">Get paid straight to your wallet.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            No more pasting addresses and checking the explorer to see who paid. A bill says what it&apos;s for, how much and by when; paying it takes one click, and
            the bill keeps the receipt.
          </p>
        </div>
        <Section id="make" index="01" title="Make a bill">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <BillForm />
            <ol className="space-y-4 self-start border border-line bg-panel-2 p-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="block text-[14px] font-semibold text-text">{t}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Section>
        <Mine index="02" />
        <Lookup index="03" />
        <Contracts index="04" />
      </main>
      <Footer />
    </div>
  );
}
