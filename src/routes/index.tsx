import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { Hero } from "../components/Hero";
import { DocumentsSection } from "../components/DocumentsSection";
import { WhySection } from "../components/WhySection";
import { HowItWorksSection } from "../components/HowItWorksSection";
import { WizardSection } from "../components/WizardSection";
import { InternationalSection } from "../components/InternationalSection";
import { PricingSection } from "../components/PricingSection";
import { CTASection } from "../components/CTASection";
import { Footer } from "../components/Footer";
import { useFadeUp } from "../hooks/useFadeUp";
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
  component: Index,
});

function Index() {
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
        <PricingSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
