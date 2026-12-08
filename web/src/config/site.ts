/**
 * Every setting for the Bills site lives here. Until the Bills contract's address is set, the site shows its
 * pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Bills",
    ticker: "BILL",
    tagline: "Payment requests on Elysium. Send a link, get paid in HYPE or any coin straight to your wallet, and keep an on-chain receipt.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    bills: "0xb3eEF5a2171AD232957de8dEd39FD960CeC45e06" as `0x${string}` | "",
    feeVault: "0xe76cdA71A7619aa2018AdC351A20928364230134" as `0x${string}` | "",
    /** The $BILL token, once launched on Montra. */
    token: "0x3F6091c7B44EB404ca980b8285d77D22B687757C" as `0x${string}` | "",
  },
  /** Block Bills was deployed at. */
  deployBlock: 19997611,

  /** ElyNames on Elysium, for typing wallets as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  bill: {
    /** Must match the contract's limit (bytes). */
    maxMemo: 140,
    /** Due-date choices on the form, in days (0 = no due date). */
    dueDays: [0, 7, 14, 30],
    /** The choice a new bill starts with. */
    defaultDueDays: 14,
  },
  /** How many payments a bill's page lists. */
  paymentsShown: 100,

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://bills.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the Bills contract's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.bills);
