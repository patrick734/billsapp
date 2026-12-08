# Bills ($BILL)

Payment requests on **Elysium mainnet** (chain 99901). You make a bill (what it's for, how much, in HYPE or any coin, who
gets paid, optionally who pays and by when) and send its link. Whoever pays connects a wallet and pays in one click. The
money goes straight to the payee, and the bill keeps every payment as a public receipt.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Bills`, `BillsFeeVault`, tests (incl. a fuzz test and a fork test), deploy and verify scripts |
| `web/` | Next.js site: make a bill, each bill's page (amount, status, pay in full or in parts, coin approval, receipts, cancel), your bills (to pay, sent, paid), any wallet's bills, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Bills.** `create(payee, payer, token, amount, due, parts, memo)`. The payee is any address that should receive the
  money: the creator's own wallet, or for example a Splits address. `payer` 0 lets anyone pay; otherwise only that
  wallet can. `token` 0 is HYPE. `due` 0 means no due date (otherwise it must be in the future). `parts` allows paying
  in several payments. The memo is 1 to 140 bytes. The payer can't be the payee.
- **Paying.** `pay(id, amount)`: send the HYPE with the call, or approve the coin first. Payments go straight to the
  payee in the same transaction; the contract never holds money. A bill can't be overpaid, and without parts only the
  whole amount is accepted. Late payments still go through. If the payee refuses HYPE, the payment fails and nothing
  changes.
- **Cancelling.** `cancel(id)`: the creator or the payee, before the bill is paid in full. What was already paid stays
  paid.
- **Fees.** `feeBps` (0.5% at launch, capped at 2%) is fixed per bill when it's made and taken only from HYPE payments,
  out of what the payee receives. It goes to the fee vault. Coin payments carry no fee; making and cancelling are free.
- **Reading.** `getBill(s)` (with the number of payments), `getPayments(id, start, count)`, `createdBy`, `payTo`,
  `billedTo`, `paidBy`, `billCount`; events `BillCreated`, `Paid`, `Cancelled`.
- **Owner:** can change only the fee for bills made later. It can't change a bill or move anyone's money.

Bills doesn't check that what a bill says is true; it's a request, and the site says to pay only bills you expect. A
coin that takes a cut on transfer is recorded at what the payer sent.

## Tests

```bash
cd contracts && npm install && forge test        # 11 tests incl. a fuzz test: any amount, fee and split into parts adds up
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract BillsFork -vv
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, a 12 HYPE bill paid 11.94 HYPE to the payee and 0.06 to the vault, and a 1M $ROOM bill was paid in two
parts with no fee; the contract held nothing afterwards.

The site was also tested end to end on a fork with browser wallets:
- the form refused a bill whose payer was the payee's own wallet, and showed 9.95 HYPE reaching the payee of a 10 HYPE bill;
- a 10 HYPE bill naming one payer: another wallet was told only that wallet can pay; the bill showed under the payer's
  "To pay"; paying it sent 9.95 HYPE to the studio and 0.05 to the vault, and the success message stayed on screen;
- a 1,000,000 $ROOM bill paid to a separate team wallet, parts allowed: one wallet approved and paid 250,000, another
  approved and paid the 750,000 left; the team got all 1,000,000 and the payments list showed both;
- a 3 HYPE bill was part-paid (1 HYPE) and then cancelled by its creator; its page said so and couldn't be paid;
- the home page listed the client's 2 paid bills and the studio's 3 sent bills; "#1" in Find opened bill #1;
- a bill viewed 8 days after its 7-day due date showed Overdue and could still be paid;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <bills>`.
3. **Fill in `web/src/config/site.ts`** (`bills`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $BILL**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $BILL launches**: set `addresses.token`.
