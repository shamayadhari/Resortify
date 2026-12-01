import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { PageIntro, PublicLayout } from "@/components/site/PublicLayout";
import { Button } from "@/components/ui/button";
import { useInViewOnce } from "@/hooks/useInViewOnce";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Resortify works — From scan to second life" },
      { name: "description", content: "Identify an item, get ranked next-life options, act on them locally, and follow your waste batch from pickup to final outcome." },
      { property: "og:title", content: "How Resortify works" },
      { property: "og:description", content: "Identify, decide, act, track and earn verified green points." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorks,
});

const STEPS = [
  { title: "Identify the item", text: "Snap a photo or pick a category. Suggestions from the scanner are clearly marked as predictions, and you can correct them." },
  { title: "Tell us its condition", text: "Working, repairable or broken. Condition changes everything about what happens next." },
  { title: "Get ranked next-life options", text: "Repair, reuse, resell, donate, recycle or dispose. Each option comes with a plain explanation of why it ranks where it does." },
  { title: "Act locally", text: "Book a pickup, list it on the reuse marketplace, donate to a verified NGO, or find a facility on the map." },
  { title: "Track the journey", text: "Collected items join a batch with its own ID and QR code. Every step, from collection to final outcome, is recorded with time and actor." },
  { title: "Earn verified points", text: "Green points arrive only after a partner confirms the activity, and never twice for the same one." },
];

function StepCard({
  index,
  title,
  text,
  isActive,
  isPassed,
  onSelect,
}: {
  index: number;
  title: string;
  text: string;
  isActive: boolean;
  isPassed: boolean;
  onSelect: () => void;
}) {
  const { ref, inView } = useInViewOnce<HTMLLIElement>(0.15);

  return (
    <li
      ref={ref}
      style={{ transitionDelay: `${Math.min(index, 5) * 60}ms` }}
      className={`relative transition-all duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${inView ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
        }`}
    >
      <span
        aria-hidden="true"
        className={`absolute -left-[3.05rem] top-2 z-10 grid size-9 place-items-center rounded-full font-display text-sm transition-all duration-300 md:-left-[4.05rem] ${isActive
            ? "scale-110 bg-forest text-forest-foreground shadow-soft ring-4 ring-emerald/25"
            : isPassed
              ? "bg-emerald text-emerald-foreground"
              : "bg-primary text-primary-foreground"
          }`}
      >
        {index + 1}
      </span>
      <div
        role="button"
        tabIndex={0}
        aria-current={isActive ? "step" : undefined}
        onClick={onSelect}
        onMouseEnter={onSelect}
        onFocus={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`cursor-pointer rounded-2xl border p-6 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isActive
            ? "-translate-y-0.5 border-forest/65 bg-[#E7EFE9]/80 shadow-md"
            : "border-border bg-paper shadow-soft hover:border-emerald/45 hover:bg-[#E7EFE9]/45"
          }`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className={`text-xl font-semibold transition-colors ${isActive ? "text-forest" : "text-foreground"}`}>
            {title}
          </h2>
          {isActive && (
            <span className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-semibold text-forest-foreground">
              Stage 0{index + 1}
            </span>
          )}
        </div>
        <p className="mt-2 text-muted-foreground">{text}</p>
      </div>
    </li>
  );
}

function HowItWorks() {
  const [activeStep, setActiveStep] = useState(0);
  const progressPct = ((activeStep + 1) / STEPS.length) * 100;
  const railPct = (activeStep / (STEPS.length - 1)) * 100;
  const current = STEPS[activeStep];

  return (
    <PublicLayout>
      <PageIntro eyebrow="How it works" title="From “what do I do with this?” to a second life.">
        <p>Six steps, designed to keep as much as possible in use and out of landfill.</p>
      </PageIntro>
      <section className="container-page py-16 md:py-20">
        <div className="mb-10 rounded-2xl border border-border bg-paper p-4 shadow-soft sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-forest/80">
            <span>
              Step {activeStep + 1} of {STEPS.length}
              {current ? ` · ${current.title}` : ""}
            </span>
            <span className="text-muted-foreground">Hover or click any stage</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-forest transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <ol className="relative space-y-6 pl-8 md:pl-12">
          <span
            aria-hidden="true"
            className="absolute top-6 bottom-6 left-[0.05rem] w-px bg-border"
          />
          <span
            aria-hidden="true"
            className="absolute top-6 left-[0.05rem] w-0.5 rounded-full bg-forest transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ height: `calc((100% - 3rem) * ${railPct / 100})` }}
          />
          {STEPS.map((s, i) => (
            <StepCard
              key={s.title}
              index={i}
              title={s.title}
              text={s.text}
              isActive={activeStep === i}
              isPassed={i < activeStep}
              onSelect={() => setActiveStep(i)}
            />
          ))}
        </ol>
        <div className="mt-14 flex flex-wrap gap-3">
          <Button asChild variant="hero" size="xl">
            <Link to="/register">Create your account</Link>
          </Button>
          <Button asChild variant="soft" size="xl">
            <Link to="/features">What's available now</Link>
          </Button>
        </div>
      </section>
    </PublicLayout>
  );
}
