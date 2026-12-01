import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { PageIntro, PublicLayout } from "@/components/site/PublicLayout";
import { useInViewOnce } from "@/hooks/useInViewOnce";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Resortify — Our mission for a circular India" },
      { name: "description", content: "Why Resortify exists: to give every discarded item its best possible next life, with scrap dealers, recyclers and NGOs as partners." },
      { property: "og:title", content: "About Resortify" },
      { property: "og:description", content: "Our mission: reuse first, recycle well, and dispose only when nothing can be recovered." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: About,
});

const PRINCIPLES = [
  { title: "Reuse before recycling", text: "Recycling is good. Keeping an item in use is better. Our recommendations always consider repair, reuse and donation first." },
  { title: "Include, don't replace", text: "India's informal scrap network already recovers enormous amounts of material. We build tools for kabadiwalas and dealers, not around them." },
  { title: "Transparency over hype", text: "We label predictions as predictions, show where prices come from, and say when availability was last confirmed." },
  { title: "Verified impact", text: "Rewards and impact numbers count only activities a partner has confirmed, each one only once." },
];

const METRICS = [
  { target: 6, suffix: "", label: "Next-life pathways", detail: "Repair, reuse, resell, donate, recycle, safe disposal" },
  { target: 7, suffix: "", label: "Connected roles", detail: "Citizens, dealers, recyclers, collectors, NGOs, orgs, admins" },
  { target: 4, suffix: "", label: "Core principles", detail: "Built for reuse-first, transparent local recovery" },
  { target: 100, suffix: "%", label: "Partner-verified points", detail: "Rewards issued only after real confirmation" },
];

function AnimatedCounter({ target, suffix, active }: { target: number; suffix: string; active: boolean }) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }

    let frame = 0;
    const duration = 850;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, target]);

  return (
    <span>
      {active ? value : 0}
      {suffix}
    </span>
  );
}

function About() {
  const metricsReveal = useInViewOnce<HTMLDivElement>(0.2);
  const principlesReveal = useInViewOnce<HTMLDivElement>(0.15);

  return (
    <PublicLayout>
      <PageIntro eyebrow="About" title="Waste is mostly a missing connection.">
        <p>
          A chair with a loose leg, a box of old textbooks, a stack of cardboard. Each has someone who
          could use it: a neighbour, an NGO, a dealer, a recycler. Resortify makes that connection
          simple, local and trustworthy.
        </p>
      </PageIntro>
      <section className="container-page py-16 md:py-20">
        <div
          ref={metricsReveal.ref}
          className={`mb-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            metricsReveal.inView ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
          }`}
        >
          {METRICS.map((m, i) => (
            <div
              key={m.label}
              style={{ transitionDelay: `${i * 75}ms` }}
              className="rounded-2xl border border-border bg-paper p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-emerald/45 hover:bg-[#E7EFE9]/60"
            >
              <p className="font-display text-3xl font-semibold text-forest md:text-4xl">
                <AnimatedCounter target={m.target} suffix={m.suffix} active={metricsReveal.inView} />
              </p>
              <p className="mt-1.5 text-sm font-semibold text-foreground">{m.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{m.detail}</p>
            </div>
          ))}
        </div>

        <div ref={principlesReveal.ref} className="grid gap-6 md:grid-cols-2">
          {PRINCIPLES.map((p, i) => (
            <div
              key={p.title}
              style={{ transitionDelay: `${i * 80}ms` }}
              className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                principlesReveal.inView
                  ? "translate-y-0 scale-100 opacity-100"
                  : "translate-y-7 scale-[0.98] opacity-0"
              }`}
            >
              <article className="h-full rounded-3xl border border-border bg-paper p-8 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-emerald/45 hover:shadow-lift">
                <span className="font-display text-sm text-emerald">Principle 0{i + 1}</span>
                <h2 className="mt-3 text-2xl font-semibold text-foreground">{p.title}</h2>
                <p className="mt-3 leading-relaxed text-muted-foreground">{p.text}</p>
              </article>
            </div>
          ))}
        </div>
        <p className="mt-12 max-w-2xl text-sm text-muted-foreground">
          Resortify is a working name while the final brand is chosen.
        </p>
      </section>
    </PublicLayout>
  );
}
