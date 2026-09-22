import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Navbar } from "../components/Navbar";
import { Hero } from "../components/Hero";
import { DocumentsSection } from "../components/DocumentsSection";
import { WhySection } from "../components/WhySection";
import { HowItWorksSection } from "../components/HowItWorksSection";
import { WizardSection } from "../components/WizardSection";
import { InternationalSection } from "../components/InternationalSection";
import { CTASection } from "../components/CTASection";
import { Footer } from "../components/Footer";
import { useFadeUp } from "../hooks/useFadeUp";
import { useAuth } from "../shared/context/AuthContext";
import { roleHomePath } from "../shared/types/auth";
import { WP_LINKS } from "../constants/wpLinks";
import i18n from "../i18n";

export const Route = createFileRoute("/")({
  head: () => {
    const title = i18n.t("home.meta.title");
    const description = i18n.t("home.meta.description");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: RootGate,
});

// The internal homepage ("/") is no longer a real destination — WordPress
// (juriswoo.com) is now always "home". This never renders the marketing
// page below; it only decides where to send whoever lands on "/": a
// logged-in user goes to their portal, a logged-out user is bounced out to
// juriswoo.com. `Index` itself is left in place (unused) rather than
// deleted, per the client's request not to remove the homepage component.
function RootGate() {
  const { role, isAuthed, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading) return;
    if (isAuthed) {
      void navigate({ to: roleHomePath(role!) });
      return;
    }
    // A full navigation (not router.navigate), so the internal "/" entry
    // is replaced rather than pushed — the back button can't return to it.
    window.location.replace(WP_LINKS.home);
  }, [isLoading, isAuthed, role, navigate]);

  // Covers the case where the browser restores this page from its
  // back/forward cache (e.g. pressing Back from juriswoo.com) instead of
  // re-running the app: bfcache restores the frozen page as-is without
  // re-executing the effect above, so redirect again explicitly.
  useEffect(() => {
    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted && !isLoading && !isAuthed) {
        window.location.replace(WP_LINKS.home);
      }
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [isLoading, isAuthed]);

  return null;
}

export function Index() {
  useFadeUp();

  return (
    <div className="jw">
      <Navbar />
      <main>
        <Hero />
        <DocumentsSection />
        <WhySection />
        <HowItWorksSection />
        <WizardSection />
        <InternationalSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
