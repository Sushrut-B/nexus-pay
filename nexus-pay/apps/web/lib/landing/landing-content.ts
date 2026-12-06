/**
 * Release 1 — landing page content contracts and editorial copy.
 *
 * All consumer-facing strings and simulated data for the Nexus Pay landing
 * page live here so presentation components stay declarative. Financial values
 * are integer minor units (paise for INR) and are formatted through the shared
 * `formatMoney` helper — no floating-point money arithmetic in the UI layer.
 */

export const SANDBOX_BADGE = "INR Sandbox · Simulated Rails";

export const NAV_ITEMS = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "About", href: "#about" },
  { label: "Security", href: "#security" },
] as const;

export const HERO = {
  eyebrow: "Personal wallet, thoughtfully built",
  headline: "Everyday payments, shared splits, and personal clarity—in one place.",
  supporting:
    "Send money to friends, split group expenses automatically, and track every rupee with instant, transparent status.",
  primaryCta: {
    label: "Start in Sandbox",
    href: "/wallet/add-money",
  },
  secondaryCta: {
    label: "Explore Features",
    href: "/#features",
  },
} as const;

export interface WalletTransaction {
  id: string;
  counterparty: string;
  role: "sent" | "received";
  amountMinor: number;
  currency: string;
  status: "PROCESSING" | "COMPLETED" | "REFUND_INITIATED";
  reference: string;
  timestamp: string;
}

export interface SplitParticipant {
  name: string;
  amountMinor: number;
  status: "PAID" | "PENDING";
}

export interface GroupExpense {
  id: string;
  label: string;
  totalMinor: number;
  currency: string;
  participants: SplitParticipant[];
}

export interface MerchantPayment {
  id: string;
  merchant: string;
  amountMinor: number;
  currency: string;
  status: "COMPLETED" | "PROCESSING";
}

export interface BudgetSummary {
  id: string;
  budgetMinor: number;
  spentMinor: number;
  currency: string;
}

export type TransactionPillarPreview = {
  kind: "transaction";
  transaction: WalletTransaction;
};

export type SplitPillarPreview = {
  kind: "split";
  expense: GroupExpense;
};

export type MerchantPillarPreview = {
  kind: "merchant";
  payment: MerchantPayment;
};

export type BudgetPillarPreview = {
  kind: "budget";
  budget: BudgetSummary;
};

export type PillarPreview =
  | TransactionPillarPreview
  | SplitPillarPreview
  | MerchantPillarPreview
  | BudgetPillarPreview;

export interface PillarItem {
  id: string;
  index: string;
  title: string;
  description: string;
  surface: "dark" | "lavender";
  features: string[];
  preview: PillarPreview;
}

export const PILLARS: PillarItem[] = [
  {
    id: "wallet",
    index: "01",
    title: "Instant Wallet & P2P Transfers",
    description:
      "Create a personal INR wallet, top up sandbox funds, and send money to contacts with transparent transaction updates.",
    surface: "dark",
    features: [
      "Personal wallet balance",
      "Sandbox top-ups",
      "Contact-based payments",
      "Transaction history",
      "Processing, Completed and Refund Initiated states",
    ],
    preview: {
      kind: "transaction",
      transaction: {
        id: "txn-1",
        counterparty: "Aarav Sharma",
        role: "sent",
        amountMinor: 50_000,
        currency: "INR",
        status: "COMPLETED",
        reference: "NPP-TX-7F3K2Q",
        timestamp: "Today · 14:32 IST",
      },
    },
  },
  {
    id: "splits",
    index: "02",
    title: "Social Splits & Group Tabs",
    description:
      "Split dinner, rent, and travel expenses equally or by custom shares. Request payments and settle group balances without complicated calculations.",
    surface: "lavender",
    features: [
      "Equal splitting",
      "Custom share allocation",
      "Group expense tracking",
      "Payment requests",
      "Outstanding balance summaries",
      "Settlement indicators",
    ],
    preview: {
      kind: "split",
      expense: {
        id: "exp-1",
        label: "Dinner · Indiranagar",
        totalMinor: 240_000,
        currency: "INR",
        participants: [
          { name: "You", amountMinor: 60_000, status: "PAID" },
          { name: "Aarav Sharma", amountMinor: 60_000, status: "PAID" },
          { name: "Meera Iyer", amountMinor: 60_000, status: "PENDING" },
          { name: "Kabir Nair", amountMinor: 60_000, status: "PENDING" },
        ],
      },
    },
  },
  {
    id: "merchant",
    index: "03",
    title: "Merchant Checkout & Recurring Bills",
    description:
      "Pay sandbox merchants through QR codes and checkout links while keeping recurring subscriptions and monthly bills organized.",
    surface: "dark",
    features: [
      "Merchant checkout preview",
      "QR payment representation",
      "Checkout links",
      "Recurring subscription summaries",
      "Utility bill tracking",
      "Payment confirmation states",
    ],
    preview: {
      kind: "merchant",
      payment: {
        id: "pay-1",
        merchant: "Nexus Market",
        amountMinor: 85_000,
        currency: "INR",
        status: "COMPLETED",
      },
    },
  },
  {
    id: "budgets",
    index: "04",
    title: "Smart Spend Insights & Budgets",
    description:
      "Understand your spending through automatic transaction categories, monthly budget tracking, and clear cash-flow summaries.",
    surface: "lavender",
    features: [
      "Spending categories",
      "Monthly budgets",
      "Budget utilization",
      "Cash-flow summaries",
      "Transaction breakdowns",
      "Insight indicators",
    ],
    preview: {
      kind: "budget",
      budget: {
        id: "bud-1",
        budgetMinor: 2_000_000,
        spentMinor: 1_250_000,
        currency: "INR",
      },
    },
  },
];

export const SHOWCASE_ACTIVITY: WalletTransaction[] = [
  {
    id: "txn-2",
    counterparty: "Zara Khan",
    role: "received",
    amountMinor: 125_000,
    currency: "INR",
    status: "COMPLETED",
    reference: "NPP-TX-9W4R8M",
    timestamp: "Yesterday · 21:14 IST",
  },
  {
    id: "txn-3",
    counterparty: "Nexus Market",
    role: "sent",
    amountMinor: 85_000,
    currency: "INR",
    status: "COMPLETED",
    reference: "NPP-TX-2B7V3P",
    timestamp: "Yesterday · 12:40 IST",
  },
  {
    id: "txn-4",
    counterparty: "Indiranagar dinner group",
    role: "sent",
    amountMinor: 60_000,
    currency: "INR",
    status: "COMPLETED",
    reference: "NPP-TX-5T8X2L",
    timestamp: "Monday · 20:05 IST",
  },
];

export const SHOWCASE_GROUP: GroupExpense = {
  id: "exp-2",
  label: "Goa trip · North Goa",
  totalMinor: 480_000,
  currency: "INR",
  participants: [
    { name: "You", amountMinor: 120_000, status: "PAID" },
    { name: "Aarav Sharma", amountMinor: 120_000, status: "PAID" },
    { name: "Meera Iyer", amountMinor: 120_000, status: "PENDING" },
    { name: "Kabir Nair", amountMinor: 120_000, status: "PENDING" },
  ],
};

export const ABOUT = {
  eyebrow: "About Us",
  statement:
    "Nexus Pay brings the speed of everyday digital payments, the convenience of shared expense management, and the clarity of personal finance into one place.",
  supporting:
    "The vision is simple: money movement should be instant, expense sharing should be fair, and financial visibility should be calm. Nexus Pay builds the wallet, the sharing and insight layers on top of a ledger that never compromises financial truth.",
} as const;

export const ABOUT_CTA = {
  label: "View Architecture & Roadmap",
  href: "/#security",
} as const;

export const SECURITY = {
  eyebrow: "Ledger integrity",
  statement: "Your balance has one source of truth.",
  supporting: [
    "Nexus Pay never invents a balance or keeps a second copy in its own database.",
    "When the ledger is unavailable, we say so clearly instead of guessing.",
    "Wallet setup is verified after creation; uncertain outcomes move into an explicit reconciliation state rather than retrying blindly.",
  ],
} as const;

/**
 * Release 1 — equal split computation for group expense previews.
 *
 * Amounts are integer minor units (paise for INR). The division is performed
 * with integer arithmetic only; any remainder is distributed deterministically
 * so per-person amounts always sum back to the group total.
 */
export function computeEqualSplit(totalMinor: number, participantCount: number): number[] {
  const count = Math.max(1, Math.floor(participantCount));
  const base = Math.floor(totalMinor / count);
  const remainder = totalMinor - base * count;
  const shares: number[] = [];
  for (let index = 0; index < count; index += 1) {
    shares.push(base + (index < remainder ? 1 : 0));
  }
  return shares;
}
