import { redirect } from "next/navigation";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { HeroSection } from "@/components/landing/hero-section";
import { StickyPillars } from "@/components/landing/sticky-pillars";
import { ShowcaseBand } from "@/components/landing/showcase-band";
import { AboutSection } from "@/components/landing/about-section";
import { SecuritySection } from "@/components/landing/security-section";
import { getAuthenticatedUser } from "@/lib/auth/session";

/**
 * Release 1 — Nexus Pay consumer landing page.
 *
 * Composes the editorial release surface: nav → hero → sticky pillars →
 * showcase band → about → security. Authenticated users are still redirected
 * to their app workspace to preserve existing behaviour.
 */
export default async function LandingPage() {
  const auth = await getAuthenticatedUser();
  if (auth) {
    redirect(auth.user.onboardingCompletedAt ? "/home" : "/onboarding");
  }

  return (
    <>
      <LandingNavbar />
      <HeroSection />
      <StickyPillars />
      <ShowcaseBand />
      <AboutSection />
      <SecuritySection />
    </>
  );
}
