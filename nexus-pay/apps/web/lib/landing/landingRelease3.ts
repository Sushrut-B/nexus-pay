/**
 * Release 3 — landing page footer content contracts.
 *
 * Centralizes footer navigation columns, labels, disclosures, newsletter
 * copy and copyright information so the footer component stays declarative.
 * Consumer navigation stays separated from Nexus Control operational
 * navigation; placeholder destinations are marked explicitly.
 */

export const FOOTER = {
  wordmark: "NEXUS PAY",
  copyright: "© 2026 Nexus Pay",
  sandboxDisclosure:
    "Nexus Pay currently operates in an INR sandbox with simulated payment\nrails unless verified external integrations are configured.",
  nexusControlDisclosure:
    "Nexus Control is a separate internal operations console.",
  badge: "INR Sandbox",
  newsletter: {
    heading: "Get product updates, split features, and sandbox release notes.",
    label: "Email address",
    placeholder: "you@example.com",
    button: "Subscribe",
    statusRequired: "Required field",
    statusInvalid: "Invalid email",
    statusSuccess: "Subscribed in preview mode",
    footnote:
      "Preview only — no email is stored or transmitted to an external service.",
  },
} as const;

/** Honest placeholder marker for destinations without a real route yet. */
export const PLACEHOLDER = "#";

export interface FooterColumn {
  id: string;
  heading: string;
  links: FooterLink[];
}

export interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
  placeholder?: boolean;
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    id: "pages",
    heading: "Pages",
    links: [
      { label: "Home", href: "/#home" },
      { label: "Features", href: "/#features" },
      { label: "About", href: "/#about" },
      { label: "Security & Trust", href: "/#security" },
    ],
  },
  {
    id: "product",
    heading: "Product",
    links: [
      { label: "Wallet & P2P", href: "/wallet/add-money" },
      { label: "Expense Splits", href: "/#features" },
      { label: "Budgets & Insights", href: "/#ai-preview" },
      { label: "Sandbox Demo", href: "/wallet/add-money" },
    ],
  },
  {
    id: "ecosystem",
    heading: "Ecosystem & Ops",
    links: [
      { label: "Architecture Overview", href: "/#about" },
      {
        label: "Nexus Control (Ops Console)",
        href: "/control/login",
        external: true,
      },
      { label: "Roadmap & Hardening", href: "/#security" },
    ],
  },
  {
    id: "legal",
    heading: "Legal & Contact",
    links: [
      { label: "Privacy & Data Hygiene", href: "/#security" },
      { label: "Terms & Sandbox Notice", href: "#sandbox-notice" },
      { label: "Support & Disputes", href: PLACEHOLDER, placeholder: true },
      {
        label: "support@nexus-pay.example",
        href: "mailto:support@nexus-pay.example",
        external: true,
        placeholder: true,
      },
    ],
  },
];
