import { redirect } from "next/navigation";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { HeroSection } from "@/components/landing/hero-section";
import { StickyPillars } from "@/components/landing/sticky-pillars";
import { ShowcaseBand } from "@/components/landing/showcase-band";
import { AboutSection } from "@/components/landing/about-section";
import { SecuritySection } from "@/components/landing/security-section";
import { WhyNexusSection } from "@/components/landing/why-nexus-section";
import { SecurityStrip } from "@/components/landing/security-strip";
import { AiPreviewShowcase } from "@/components/landing/ai-preview-showcase";
import { LavenderCtaBanner } from "@/components/landing/lavender-cta-banner";
import { FooterSection } from "@/components/landing/footer-section";
import { getAuthenticatedUser } from "@/lib/auth/session";

/**
 * Release 1 + Release 2 + Release 3 — Nexus Pay consumer landing page.
 *
 * Storytelling progression:
 * Release 1 — what Nexus Pay is and what users can do:
 *   nav → hero → sticky pillars → showcase band → about → security
 * Release 2 — why users can trust it, how intelligent assistance works,
 * how to get started:
 *   why nexus pay → protection & alerts strip → AI preview → CTA banner
 * Release 3 — footer ecosystem, newsletter preview and polish:
 *   footer (wordmark, newsletter, navigation, disclosures, baseline strip)
 *
 * Authenticated users are still redirected to their app workspace to
 * preserve existing behaviour.
 */
export default async function LandingPage() {
  const auth = await getAuthenticatedUser();
  if (auth) {
    redirect(auth.user.onboardingCompletedAt ? "/home" : "/onboarding");
  }

  return (
    <>
      <LandingNavbar />
      <main id="main-content">
        <HeroSection />
        <StickyPillars />
        <ShowcaseBand />
        <AboutSection />
        <SecuritySection />

        <WhyNexusSection />
        <SecurityStrip />
        <AiPreviewShowcase />
        <LavenderCtaBanner />
      </main>
      <FooterSection />
    </>
  );
}
