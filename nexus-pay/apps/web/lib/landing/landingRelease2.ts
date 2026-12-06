/**
 * Release 2 — landing page content contracts for trust architecture,
 * protection & alerts strip, AI-assisted finance previews, and conversion banner.
 *
 * All consumer-facing strings and deterministic sample data live here so
 * presentation components stay declarative. Financial values are integer minor
 * units (paise for INR) and are formatted through the shared `formatMoney`
 * helper.
 */

export const SANDBOX_DISCLAIMER = "INR Sandbox · Simulated Rails";

/** Release 2 section anchors. */
export const R2_ANCHORS = {
  whyNexus: "#why-nexus-pay",
  securityStrip: "#protection-strip",
  aiPreview: "#ai-preview",
  cta: "#ready-cta",
} as const;

/**
 * Section A — Why Nexus Pay: Trust Architecture
 */

export const WHY_NEXUS = {
  eyebrow: "WHY NEXUS PAY",
  headline: "Reliability you feel in every tap, not jargon you have to decode.",
  supporting:
    "Everyday money movement should feel predictable and transparent. Nexus Pay brings clear payment updates, connected transaction context, and understandable account controls into one dependable experience.",
  cta: {
    label: "See How It Works",
    href: "#ai-preview",
  },
} as const;

export interface TrustCardTransaction {
  id: string;
  recipient: string;
  amountMinor: number;
  currency: string;
  status: "PROCESSING" | "COMPLETED" | "REFUND_INITIATED";
  reference: string;
  timestamp: string;
}

export interface SettlementCardData {
  id: string;
  index: string;
  title: string;
  description: string;
  surface: "dark";
  preview: SettlementCardPreview;
  cta?: { label: string; href: string };
}

export type SettlementCardPreview =
  | { kind: "transaction"; transaction: TrustCardTransaction }
  | { kind: "sharedContext"; group: GroupContextSnapshot }
  | { kind: "limits"; limits: LimitSnapshot };

export interface GroupContextSnapshot {
  id: string;
  label: string;
  totalMinor: number;
  currency: string;
  participants: number;
  equalShareMinor: number;
  paidCount: number;
  pendingCount: number;
  remainingCount: number;
}

export interface LimitSnapshot {
  id: string;
  availableMinor: number;
  dailyLimitMinor: number;
  usedMinor: number;
  currency: string;
}

export const TRUST_CARDS: SettlementCardData[] = [
  {
    id: "settlement-states",
    index: "01",
    title: "Clear Settlement States",
    description:
      "Know what happened to every payment without guessing. Each transfer displays an understandable status, timestamp, and transaction reference.",
    surface: "dark",
    preview: {
      kind: "transaction",
      transaction: {
        id: "txn-settle-1",
        recipient: "Rahul",
        amountMinor: 125_000,
        currency: "INR",
        status: "COMPLETED",
        reference: "NPX-TRX-10241",
        timestamp: "Today · 14:32 IST",
      },
    },
    cta: { label: "See How It Works", href: "#ai-preview" },
  },
  {
    id: "shared-context",
    index: "02",
    title: "Shared Context Without Friction",
    description:
      "Keep shared expenses, payment requests, and merchant receipts connected so everyone understands what was paid, what remains, and who owes what.",
    surface: "dark",
    preview: {
      kind: "sharedContext",
      group: {
        id: "group-weekend-dinner",
        label: "Weekend Dinner",
        totalMinor: 240_000,
        currency: "INR",
        participants: 4,
        equalShareMinor: 60_000,
        paidCount: 2,
        pendingCount: 1,
        remainingCount: 1,
      },
    },
  },
  {
    id: "transparent-limits",
    index: "03",
    title: "Transparent Limits & Controls",
    description:
      "Understand available sandbox funds, spending limits, and the next steps when something needs attention.",
    surface: "dark",
    preview: {
      kind: "limits",
      limits: {
        id: "limits-wallet",
        availableMinor: 850_000,
        dailyLimitMinor: 1_000_000,
        usedMinor: 250_000,
        currency: "INR",
      },
    },
  },
];

/**
 * Section B — Protection & Alerts Strip
 */

export const SECURITY_STRIP = {
  eyebrow: "PROTECTION & ALERTS",
  statement: "Designed to protect your account and your data.",
  boundaryDisclosure:
    "Internal infrastructure observability, cluster telemetry, tracing, and chaos verification are managed separately through Nexus Control.",
  nexusControlLink: {
    label: "Nexus Control ↗",
    href: "/control/login",
  },
} as const;

export interface ProtectionPillar {
  id: string;
  index: string;
  heading: string;
  description: string;
  principles: string[];
}

export const PROTECTION_PILLARS: ProtectionPillar[] = [
  {
    id: "auth-session",
    index: "01",
    heading: "Strong Auth & Session Guard",
    description:
      "Protected sign-in, controlled sessions, and resource-level ownership checks help keep account activity isolated.",
    principles: [
      "Authentication",
      "Session management",
      "Account isolation",
      "Resource ownership",
      "Controlled access",
    ],
  },
  {
    id: "data-payload",
    index: "02",
    heading: "Data & Payload Protection",
    description:
      "Sensitive identifiers are masked in user-facing displays, inputs are validated, and exposed information is kept to what is necessary.",
    principles: [
      "Sensitive-data masking",
      "Input validation",
      "Safe display practices",
      "Structured error handling",
      "Reduced exposure",
    ],
  },
  {
    id: "activity-alerts",
    index: "03",
    heading: "Instant Activity & Risk Alerts",
    description:
      "Stay informed about transfers, payment requests, budget thresholds, and activity that may need your attention.",
    principles: [
      "Transfer notifications",
      "Group payment requests",
      "Budget threshold alerts",
      "Unusual activity cues",
      "Clear explanations",
    ],
  },
];

/**
 * Section C — Interactive AI & Smart Finance Preview
 */

export const AI_PREVIEW = {
  eyebrow: "AI ASSIST · ADVISORY PREVIEW",
  headline: "Smarter ways to manage your money.",
  disclosure:
    "Illustrative insights generated from sample sandbox activity. Financial calculations and authorization decisions remain governed by deterministic application rules.",
  tabs: [
    { id: "SMART_SPLIT", label: "Smart Split & Categorizer" },
    { id: "SPEND_BUDGET", label: "Spend & Budget Pulse" },
    { id: "ANOMALY_DISPUTE", label: "Anomaly & Dispute Helper" },
  ],
} as const;

export interface SplitParticipantPreview {
  name: string;
  shareMinor: number;
}

export interface SplitPreviewData {
  label: string;
  totalMinor: number;
  currency: string;
  participants: SplitParticipantPreview[];
  mode: "EQUAL" | "CUSTOM";
  categorySuggestion: string;
  categoryOptions: string[];
}

export interface BudgetPreviewData {
  monthlyBudgetMinor: number;
  totalSpentMinor: number;
  currency: string;
  categories: Array<{ category: string; amountMinor: number }>;
  recurringSubscriptions: Array<{
    name: string;
    amountMinor: number;
    cadence: string;
  }>;
  summary: string;
}

export interface RiskPreviewData {
  id: string;
  title: string;
  transactionId: string;
  amountMinor: number;
  currency: string;
  merchant: string;
  status: "COMPLETED" | "NEEDS_REVIEW" | "FLAGGED";
  riskIndicator: string | null;
  explanation: string;
  recommendedAction: string;
}

export const AI_PREVIEW_DATA: {
  split: SplitPreviewData;
  budget: BudgetPreviewData;
  riskScenarios: RiskPreviewData[];
} = {
  split: {
    label: "Dinner at The Daily Table",
    totalMinor: 240_000,
    currency: "INR",
    participants: [
      { name: "You", shareMinor: 60_000 },
      { name: "Rahul", shareMinor: 60_000 },
      { name: "Ananya", shareMinor: 60_000 },
      { name: "Karan", shareMinor: 60_000 },
    ],
    mode: "EQUAL",
    categorySuggestion: "Dining",
    categoryOptions: ["Dining", "Groceries", "Travel", "Utilities", "Entertainment"],
  },
  budget: {
    monthlyBudgetMinor: 2_000_000,
    totalSpentMinor: 1_250_000,
    currency: "INR",
    categories: [
      { category: "Dining", amountMinor: 350_000 },
      { category: "Shopping", amountMinor: 280_000 },
      { category: "Transport", amountMinor: 220_000 },
      { category: "Groceries", amountMinor: 250_000 },
      { category: "Subscriptions", amountMinor: 150_000 },
    ],
    recurringSubscriptions: [
      { name: "Music subscription", amountMinor: 199_00, cadence: "MONTHLY" },
      { name: "Video subscription", amountMinor: 299_00, cadence: "MONTHLY" },
      { name: "Cloud storage", amountMinor: 149_00, cadence: "MONTHLY" },
    ],
    summary:
      "Your spending is currently within the monthly budget. Dining and shopping account for a significant portion of this month's activity. Recurring subscriptions contribute ₹647 to your monthly expenses.",
  },
  riskScenarios: [
    {
      id: "NORMAL",
      title: "Normal transaction",
      transactionId: "NPX-TRX-10241",
      amountMinor: 1_250_000,
      currency: "INR",
      merchant: "Nexus Market",
      status: "COMPLETED",
      riskIndicator: null,
      explanation: "This payment follows the spending pattern shown in the sample activity.",
      recommendedAction: "No further action needed.",
    },
    {
      id: "UNUSUAL",
      title: "Unusual amount",
      transactionId: "NPX-TRX-10242",
      amountMinor: 750_000,
      currency: "INR",
      merchant: "Unknown Sample Merchant",
      status: "NEEDS_REVIEW",
      riskIndicator: "Unusual activity pattern",
      explanation:
        "This transfer differs from the spending pattern shown in the sample activity. Review the recipient and transaction details before taking further action.",
      recommendedAction: "Review Transaction",
    },
    {
      id: "DUPLICATE",
      title: "Potential duplicate transaction",
      transactionId: "NPX-TRX-10243",
      amountMinor: 250_000,
      currency: "INR",
      merchant: "Nexus Market",
      status: "FLAGGED",
      riskIndicator: "Possible duplicate",
      explanation:
        "A similar amount was sent to this merchant recently. Confirm whether this is a repeated purchase or a duplicate entry.",
      recommendedAction: "Review Transaction",
    },
  ],
};

/**
 * Section D — Lavender Conversion Banner
 */

export const LAVENDER_CTA = {
  eyebrow: "READY TO GET STARTED?",
  headline: "Ready to experience simpler money and shared splits?",
  supporting:
    "Explore the Nexus Pay sandbox, try everyday payment experiences, and see how connected money management can feel.",
  primary: {
    label: "Launch Sandbox",
    href: "/wallet/add-money",
  },
  secondary: {
    label: "Explore Ops Console",
    href: "/control/login",
  },
} as const;
