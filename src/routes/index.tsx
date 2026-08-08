import { createFileRoute } from "@tanstack/react-router";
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

const title = "JurisWoo — AI legal documents for SMEs";
const description =
  "Generate contracts and everyday legal documents in a few guided steps, adapted to your jurisdictions and languages, with optional local expert review.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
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
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
