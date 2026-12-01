import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Clock } from "lucide-react";
import { useState } from "react";

import { PageIntro, PublicLayout } from "@/components/site/PublicLayout";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Resortify features & roadmap" },
      {
        name: "description",
        content:
          "What Resortify offers: reporting, recommendations, recycling map, pickups, marketplace, fair pricing, QR tracking, donations, rewards and more.",
      },
      { property: "og:title", content: "Resortify features & roadmap" },
      { property: "og:description", content: "Every Resortify module, with its rollout phase." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Features,
});

type AudienceFilter = "all" | "citizens" | "dealers" | "ngos";
type AudienceTag = Exclude<AudienceFilter, "all">;

const FILTERS: { id: AudienceFilter; label: string }[] = [
  { id: "all", label: "All modules" },
  { id: "citizens", label: "Citizens" },
  { id: "dealers", label: "Dealers & Recyclers" },
  { id: "ngos", label: "NGOs & Collectors" },
];

const MODULES: { phase: number; title: string; text: string; audiences: AudienceTag[] }[] = [
  {
    phase: 1,
    title: "Accounts for every role",
    text: "Citizens, dealers, recyclers, collectors, NGOs, organisations and administrators, each with their own dashboard.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 2,
    title: "Item reporting with photos",
    text: "Describe an e-waste item, add up to four photos, and get a category suggestion you can correct.",
    audiences: ["citizens"],
  },
  {
    phase: 2,
    title: "Next-life recommendations",
    text: "Ranked repair, sell, donate or recycle options with reasons, indicative values and safety warnings.",
    audiences: ["citizens"],
  },
  {
    phase: 3,
    title: "Recycling map",
    text: "Nearby recyclers, dealers, NGOs and collection points by category, with a clear Verified badge.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 3,
    title: "Pickups with live status",
    text: "Book one-time, daily, weekly or monthly e-waste pickups and follow each step from request to delivery.",
    audiences: ["citizens", "ngos"],
  },
  {
    phase: 4,
    title: "Reuse marketplace",
    text: "List working or repairable items, receive offers flagged against a fair range, and agree a sale.",
    audiences: ["citizens", "dealers"],
  },
  {
    phase: 4,
    title: "Fair price & weight",
    text: "Indicative price ranges, dealer-published rates per kg, and weights recorded at pickup and at intake.",
    audiences: ["citizens", "dealers"],
  },
  {
    phase: 4,
    title: "Dealer and recycler tools",
    text: "Publish rates, weigh deliveries, record recovered materials and issue recycling certificates.",
    audiences: ["dealers"],
  },
  {
    phase: 5,
    title: "QR lifecycle tracking",
    text: "Every item gets a QR code and a public page showing its journey, with no personal details.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 5,
    title: "NGO donations",
    text: "NGOs post what they need and citizens donate working devices to verified organisations.",
    audiences: ["citizens", "ngos"],
  },
  {
    phase: 5,
    title: "Organisation drives",
    text: "Businesses and colleges plan bulk collection drives and get a completion report.",
    audiences: ["ngos"],
  },
  {
    phase: 6,
    title: "Rewards",
    text: "Points for real actions, levels, badges and a catalogue to redeem them.",
    audiences: ["citizens"],
  },
  {
    phase: 6,
    title: "Community",
    text: "Share tips, ask questions and announce events, with reporting and moderation.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 6,
    title: "Recycling assistant",
    text: "Answers from Resortify's built-in guide. It is a searchable guide, not an AI model, and says so when it doesn't know.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 6,
    title: "Impact analytics",
    text: "Your totals and charts, and platform-wide analytics for administrators. CO2 figures are labelled estimates.",
    audiences: ["citizens", "dealers", "ngos"],
  },
  {
    phase: 7,
    title: "Security & reliability",
    text: "Role-based access, partner verification, input guards, rate limits, audit log, tests and deployment files.",
    audiences: ["citizens", "dealers", "ngos"],
  },
];

const CURRENT_PHASE = 7;

function Features() {
  const [filter, setFilter] = useState<AudienceFilter>("all");
  const visible =
    filter === "all" ? MODULES : MODULES.filter((m) => m.audiences.includes(filter));

  return (
    <PublicLayout>
      <PageIntro eyebrow="Features" title="Everything Resortify does today.">
        <p>
          Every module below is live. Figures such as prices and CO2 savings are indicative
          estimates and are labelled that way in the app.
        </p>
      </PageIntro>
      <section className="container-page py-16 md:py-20">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter features by role">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-medium transition-all duration-200 ${active
                      ? "border-forest bg-forest text-forest-foreground shadow-soft"
                      : "border-border bg-paper text-foreground/80 hover:border-emerald/50 hover:bg-[#E7EFE9]/70"
                    }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            Showing {visible.length} of {MODULES.length} live modules
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((m, i) => {
            const live = m.phase <= CURRENT_PHASE;
            return (
              <article
                key={`${filter}-${m.title}`}
                style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
                className="flex flex-col rounded-2xl border border-border bg-paper p-6 shadow-soft transition-all duration-200 hover:-translate-y-1 hover:border-emerald/55 hover:shadow-md hover:ring-1 hover:ring-emerald/25 animate-[auth-field-in_340ms_cubic-bezier(0.22,1,0.36,1)_both]"
              >
                <div className="flex items-center justify-between">
                  {live ? (
                    <Badge className="gap-1 rounded-full bg-success text-success-foreground hover:bg-success">
                      <CheckCircle2 className="size-3.5" /> Available now
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 rounded-full text-muted-foreground">
                      <Clock className="size-3.5" /> Phase {m.phase}
                    </Badge>
                  )}
                </div>
                <h2 className="mt-5 text-xl font-semibold text-foreground">{m.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{m.text}</p>
              </article>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}
