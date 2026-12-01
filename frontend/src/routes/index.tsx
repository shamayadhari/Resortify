import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  HandHeart,
  Hammer,
  Map,
  QrCode,
  Recycle,
  RefreshCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { PublicLayout } from "@/components/site/PublicLayout";
import { Button } from "@/components/ui/button";
import { useInViewOnce } from "@/hooks/useInViewOnce";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Resortify — Find the best next life for every item" },
      {
        name: "description",
        content:
          "Repair, reuse, resell, donate or recycle. Resortify connects households with scrap dealers, recyclers and NGOs near them.",
      },
      { property: "og:title", content: "Resortify — Find the best next life for every item" },
      {
        property: "og:description",
        content:
          "A reuse-first circular economy platform connecting citizens, scrap dealers, recyclers and NGOs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const NEXT_LIVES = [
  {
    icon: Hammer,
    label: "Repair",
    text: "Fix it and keep using it.",
    example: "Loose wooden chair joint or toaster heating coil fixed locally.",
    tip: "Quick tip: Test cords, hinges, or batteries before replacing the whole item.",
  },
  {
    icon: RefreshCcw,
    label: "Reuse",
    text: "Give it a new purpose at home.",
    example: "Glass jars for pantry storage or denim upcycled into utility pouches.",
    tip: "Quick tip: Clean, dry containers and sturdy fabrics stay useful for years.",
  },
  {
    icon: Store,
    label: "Resell",
    text: "Sell to someone nearby who needs it.",
    example: "Working brass lamp, spare monitor, or solid-wood shelf for local pickup.",
    tip: "Quick tip: Note model details and minor wear honestly to match faster.",
  },
  {
    icon: HandHeart,
    label: "Donate",
    text: "Match with a verified NGO's needs.",
    example: "Clean winter coat or sturdy furniture matched to a local shelter drive.",
    tip: "Quick tip: Check active NGO wishlists so items arrive where they are needed.",
  },
  {
    icon: Recycle,
    label: "Recycle",
    text: "Route it to a facility that accepts it.",
    example: "Broken electronics or sorted glass weighed at a verified drop-off.",
    tip: "Quick tip: Separate cables, metals, and glass for cleaner recovery.",
  },
  {
    icon: Trash2,
    label: "Dispose safely",
    text: "Only when nothing can be recovered.",
    example: "Swollen lithium cells or cracked fluorescent tubes sent to hazmat bins.",
    tip: "Quick tip: Never mix damaged batteries with regular household waste.",
  },
];

const PILLARS = [
  {
    icon: BadgeCheck,
    title: "Smart next-life recommendations",
    text: "Transparent, rule-based ranking that explains why each option fits your item.",
  },
  {
    icon: Map,
    title: "Verified local recycling",
    text: "Facility availability shows when it was last confirmed, never guessed.",
  },
  {
    icon: Scale,
    title: "Fair prices, real weights",
    text: "Dealer-published prices per kilogram, with estimated and verified weights on every receipt.",
  },
  {
    icon: QrCode,
    title: "QR lifecycle tracking",
    text: "Every batch gets an ID and QR code with a timestamped, append-only journey.",
  },
  {
    icon: Users,
    title: "Scrap dealers included",
    text: "Traditional kabadiwalas get digital tools, not replaced by them.",
  },
  {
    icon: ShieldCheck,
    title: "Rewards only when verified",
    text: "Green points are awarded after a partner confirms the activity, once.",
  },
];

const ACTION_STYLE: Record<string, { dot: string; badge: string }> = {
  Repair: {
    dot: "bg-amber-500",
    badge: "border-amber-500/25 bg-amber-500/12 text-amber-950",
  },
  Reuse: {
    dot: "bg-emerald",
    badge: "border-emerald/30 bg-emerald/15 text-forest",
  },
  Donate: {
    dot: "bg-sky-500",
    badge: "border-sky-500/25 bg-sky-500/12 text-sky-950",
  },
  Recycle: {
    dot: "bg-teal-600",
    badge: "border-teal-600/25 bg-teal-600/12 text-teal-950",
  },
  Resell: {
    dot: "bg-violet-500",
    badge: "border-violet-500/25 bg-violet-500/12 text-violet-950",
  },
  "Dispose safely": {
    dot: "bg-rose-500",
    badge: "border-rose-500/25 bg-rose-500/12 text-rose-950",
  },
};

type HeroOption = { num: string; action: string; note: string };
type SmartMatchResult = { item: string; options: HeroOption[]; wasteSaved: string };

const QUICK_TRY_CHIPS = [
  "Cracked phone screen",
  "Old brass lamp",
  "Winter coat",
  "Glass jars",
] as const;

const SMART_PRESETS: Record<string, SmartMatchResult> = {
  "cracked phone screen": {
    item: "Cracked phone screen",
    options: [
      { num: "1.", action: "Repair", note: "display swap" },
      { num: "2.", action: "Resell", note: "working parts" },
      { num: "3.", action: "Recycle", note: "e-waste center" },
    ],
    wasteSaved: "Est. ~0.4 kg e-waste saved",
  },
  "old brass lamp": {
    item: "Old brass lamp",
    options: [
      { num: "1.", action: "Repair", note: "rewire socket" },
      { num: "2.", action: "Resell", note: "vintage decor" },
      { num: "3.", action: "Recycle", note: "brass recovery" },
    ],
    wasteSaved: "Est. ~2.3 kg metal saved",
  },
  "winter coat": {
    item: "Winter coat",
    options: [
      { num: "1.", action: "Reuse", note: "mend lining" },
      { num: "2.", action: "Donate", note: "winter shelter" },
      { num: "3.", action: "Resell", note: "local thrift" },
    ],
    wasteSaved: "Est. ~1.4 kg textile saved",
  },
  "glass jars": {
    item: "Glass jars",
    options: [
      { num: "1.", action: "Reuse", note: "pantry storage" },
      { num: "2.", action: "Donate", note: "community kitchen" },
      { num: "3.", action: "Recycle", note: "glass drop-off" },
    ],
    wasteSaved: "Est. ~1.8 kg glass saved",
  },
};

const SMART_RULES: { keywords: RegExp; result: Omit<SmartMatchResult, "item"> }[] = [
  {
    keywords: /battery|cell|bulb|tube|paint|chemical|acid/i,
    result: {
      options: [
        { num: "1.", action: "Recycle", note: "certified drop-off" },
        { num: "2.", action: "Dispose safely", note: "hazardous bay" },
      ],
      wasteSaved: "Est. ~0.6 kg hazard diverted",
    },
  },
  {
    keywords: /phone|screen|laptop|tablet|charger|cable|toaster|kettle|fan|monitor|tv|printer/i,
    result: {
      options: [
        { num: "1.", action: "Repair", note: "local technician" },
        { num: "2.", action: "Resell", note: "refurbish buyer" },
        { num: "3.", action: "Recycle", note: "e-waste center" },
      ],
      wasteSaved: "Est. ~1.6 kg e-waste saved",
    },
  },
  {
    keywords: /coat|jacket|shirt|jeans|denim|shoe|dress|blanket|cloth|sweater/i,
    result: {
      options: [
        { num: "1.", action: "Reuse", note: "upcycle / mend" },
        { num: "2.", action: "Donate", note: "NGO clothing drive" },
        { num: "3.", action: "Resell", note: "local thrift" },
      ],
      wasteSaved: "Est. ~1.2 kg textile saved",
    },
  },
  {
    keywords: /lamp|brass|iron|steel|copper|metal|pan|utensil|bicycle/i,
    result: {
      options: [
        { num: "1.", action: "Repair", note: "tune or rewire" },
        { num: "2.", action: "Resell", note: "secondhand buyer" },
        { num: "3.", action: "Recycle", note: "scrap dealer" },
      ],
      wasteSaved: "Est. ~2.5 kg metal saved",
    },
  },
  {
    keywords: /jar|glass|bottle|container/i,
    result: {
      options: [
        { num: "1.", action: "Reuse", note: "home storage" },
        { num: "2.", action: "Recycle", note: "glass drop-off" },
      ],
      wasteSaved: "Est. ~1.5 kg glass saved",
    },
  },
  {
    keywords: /chair|table|desk|wood|shelf|book|cardboard|paper/i,
    result: {
      options: [
        { num: "1.", action: "Repair", note: "tighten or refinish" },
        { num: "2.", action: "Donate", note: "school or NGO" },
        { num: "3.", action: "Resell", note: "local pickup" },
      ],
      wasteSaved: "Est. ~4.2 kg material saved",
    },
  },
];

function matchHeroItem(rawQuery: string): SmartMatchResult {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return {
      item: "Broken toaster",
      options: [
        { num: "1.", action: "Repair", note: "heating coil" },
        { num: "2.", action: "Recycle", note: "e-waste center" },
      ],
      wasteSaved: "Est. ~1.2 kg e-waste saved",
    };
  }
  const preset = SMART_PRESETS[trimmed.toLowerCase()];
  if (preset) return preset;

  const matched = SMART_RULES.find((rule) => rule.keywords.test(trimmed));
  if (matched) return { item: trimmed, ...matched.result };

  return {
    item: trimmed,
    options: [
      { num: "1.", action: "Reuse", note: "second life" },
      { num: "2.", action: "Donate", note: "local NGO" },
      { num: "3.", action: "Recycle", note: "nearby drop-off" },
    ],
    wasteSaved: "Est. ~1.5 kg waste saved",
  };
}

const HERO_CARDS = [
  {
    id: "smart-match",
    tag: "Smart match",
    item: "Broken toaster",
    options: [
      { num: "1.", action: "Repair", note: "heating coil" },
      { num: "2.", action: "Recycle", note: "e-waste center" },
    ],
    wrapperClass: "lg:top-0 lg:left-[2%] xl:left-[4%] hero-float-1",
    parallaxClass: "hero-parallax-1",
    tiltClass: "lg:rotate-1",
  },
  {
    id: "local-pick",
    tag: "Local pick",
    item: "Denim jacket",
    options: [
      { num: "1.", action: "Reuse", note: "upcycle patch" },
      { num: "2.", action: "Donate", note: "local shelter" },
    ],
    wrapperClass: "lg:top-14 lg:right-0 hero-float-2",
    parallaxClass: "hero-parallax-2",
    tiltClass: "lg:-rotate-2",
  },
  {
    id: "eco-route",
    tag: "Eco route",
    item: "Glass jars",
    options: [
      { num: "1.", action: "Reuse", note: "pantry storage" },
      { num: "2.", action: "Recycle", note: "glass drop-off" },
    ],
    wrapperClass: "lg:bottom-4 lg:left-[3%] xl:left-[8%] hero-float-3",
    parallaxClass: "hero-parallax-3",
    tiltClass: "lg:-rotate-[1.5deg]",
  },
  {
    id: "next-life",
    tag: "Next life",
    item: "Old wooden chair",
    options: [
      { num: "1.", action: "Repair", note: "loose joint" },
      { num: "2.", action: "Donate", note: "NGO need nearby" },
      { num: "3.", action: "Resell", note: "local demand" },
    ],
    wrapperClass: "lg:-bottom-2 lg:right-0 xl:right-[2%] hero-float-4",
    parallaxClass: "hero-parallax-4",
    tiltClass: "lg:rotate-[1.5deg]",
  },
];

type EditorialHeadingProps = {
  eyebrow: string;
  line1: string;
  line2: string;
  inView: boolean;
  headingClassName?: string;
};

function EditorialHeading({
  eyebrow,
  line1,
  line2,
  inView,
  headingClassName = "text-foreground",
}: EditorialHeadingProps) {
  return (
    <div>
      <p
        className={`eyebrow transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${inView ? "translate-x-0 opacity-100" : "-translate-x-6 opacity-0"
          }`}
      >
        {eyebrow}
      </p>
      <h2 className={`mt-3 text-3xl font-semibold md:text-5xl ${headingClassName}`}>
        <span className="block overflow-hidden">
          <span
            className={`block transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] delay-[80ms] ${inView ? "translate-y-0 opacity-100" : "translate-y-[105%] opacity-0"
              }`}
          >
            {line1}
          </span>
        </span>
        <span className="block overflow-hidden">
          <span
            className={`block transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] delay-[180ms] ${inView ? "translate-y-0 opacity-100" : "translate-y-[105%] opacity-0"
              }`}
          >
            {line2}
          </span>
        </span>
      </h2>
    </div>
  );
}

function Index() {
  const [testQuery, setTestQuery] = useState("");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [activeFuture, setActiveFuture] = useState<string | null>(null);

  const heroClusterRef = useRef<HTMLDivElement | null>(null);
  const parallaxFrameRef = useRef(0);

  const nextLivesReveal = useInViewOnce<HTMLElement>(0.16);
  const pillarsReveal = useInViewOnce<HTMLElement>(0.16);
  const ctaReveal = useInViewOnce<HTMLElement>(0.18);

  const smartMatch = matchHeroItem(testQuery);
  const isTestingItem = testQuery.trim().length > 0;

  useEffect(() => {
    return () => {
      if (parallaxFrameRef.current) window.cancelAnimationFrame(parallaxFrameRef.current);
    };
  }, []);

  const setParallax = (x: number, y: number) => {
    const el = heroClusterRef.current;
    if (!el) return;
    if (parallaxFrameRef.current) window.cancelAnimationFrame(parallaxFrameRef.current);
    parallaxFrameRef.current = window.requestAnimationFrame(() => {
      el.style.setProperty("--mx", x.toFixed(3));
      el.style.setProperty("--my", y.toFixed(3));
    });
  };

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setParallax(x, y);
  };

  const handleQueryChange = (value: string) => {
    setTestQuery(value);
    if (value.trim().length > 0) {
      setSelectedCardId("smart-match");
    }
  };

  return (
    <PublicLayout>
      {/* Opening */}
      <section
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={() => setParallax(0, 0)}
        className="relative flex min-h-[calc(100vh-65px)] items-center overflow-hidden bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/assets/workshop-hero.jpg')" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(247, 245, 240, 0.78) 0%, rgba(235, 245, 238, 0.52) 55%, rgba(247, 245, 240, 0.42) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-28 md:h-36"
          style={{
            background:
              "linear-gradient(to bottom, rgba(247, 245, 240, 0) 0%, rgba(247, 245, 240, 0.65) 58%, var(--background) 100%)",
          }}
        />
        <div className="container-page relative z-10 grid items-center gap-10 py-10 md:py-14 lg:grid-cols-[1.04fr_1fr] lg:gap-12">
          <div>
            <p className="eyebrow animate-rise">Circular economy, made local</p>
            <h1 className="mt-5 animate-rise text-5xl font-semibold leading-[1.02] text-foreground md:text-7xl [animation-delay:80ms]">
              Every item deserves a <em className="font-normal text-emerald">next life</em>.
            </h1>
            <p className="mt-6 max-w-xl animate-rise text-lg leading-relaxed text-foreground/85 [animation-delay:160ms]">
              Resortify helps you decide whether to repair, reuse, resell, donate or recycle what
              you no longer need, and connects you with the dealers, recyclers and NGOs around you.
            </p>
            <div className="mt-8 flex animate-rise flex-wrap gap-3 [animation-delay:240ms]">
              <Button asChild variant="hero" size="xl">
                <Link to="/register">
                  Create a free account <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="soft" size="xl">
                <Link to="/how-it-works">See how it works</Link>
              </Button>
            </div>

            {/* Interactive Test-an-Item quick-try bar */}
            <div className="mt-6 max-w-xl animate-rise rounded-2xl border border-white/75 bg-white/75 p-3.5 shadow-[0_10px_28px_rgba(20,40,30,0.06)] backdrop-blur-md [animation-delay:300ms]">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="hero-test-item"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-forest/80"
                >
                  <Sparkles className="size-3.5 text-emerald" />
                  Test an item
                </label>
                <span className="text-[11px] font-medium text-muted-foreground">
                  Live preview · estimates
                </span>
              </div>

              <div className="relative mt-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="hero-test-item"
                  type="text"
                  value={testQuery}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="Type an item (e.g. old laptop, cracked phone, brass lamp)..."
                  className="h-9 w-full rounded-xl border border-border/80 bg-paper/90 pr-16 pl-9 text-sm text-foreground placeholder:text-muted-foreground/80 focus:border-emerald focus:outline-none focus:ring-2 focus:ring-emerald/25"
                />
                {isTestingItem && (
                  <button
                    type="button"
                    onClick={() => {
                      setTestQuery("");
                      setSelectedCardId(null);
                    }}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_TRY_CHIPS.map((chip) => {
                  const active = testQuery.trim().toLowerCase() === chip.toLowerCase();
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleQueryChange(active ? "" : chip)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${active
                          ? "border-forest bg-forest text-forest-foreground"
                          : "border-border/80 bg-paper/85 text-foreground/85 hover:border-emerald/50 hover:bg-[#E7EFE9]/80"
                        }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div
            ref={heroClusterRef}
            className="relative z-10 grid grid-cols-1 gap-4 animate-fade [animation-delay:200ms] sm:grid-cols-2 lg:block lg:min-h-[480px]"
          >
            {HERO_CARDS.map((card) => {
              const isSmartMatch = card.id === "smart-match";
              const displayItem = isSmartMatch ? smartMatch.item : card.item;
              const displayOptions = isSmartMatch ? smartMatch.options : card.options;
              const isSelected = selectedCardId === card.id;
              const toggle = () =>
                setSelectedCardId((prev) => (prev === card.id ? null : card.id));

              return (
                <div
                  key={card.id}
                  className={`hero-float lg:absolute lg:w-[218px] xl:w-[248px] ${card.wrapperClass} ${isSelected ? "z-30" : "z-20 hover:z-30"
                    }`}
                >
                  <div className={`hero-parallax ${card.parallaxClass}`}>
                    <article
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={toggle}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggle();
                        }
                      }}
                      className={`cursor-pointer rounded-2xl border p-4 backdrop-blur-md transition-all duration-300 hover:-translate-y-2 hover:scale-[1.03] hover:rotate-0 hover:bg-white/95 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isSelected
                          ? "border-emerald/55 bg-white/95 shadow-xl ring-2 ring-emerald/30 lg:rotate-0"
                          : `border-white/70 bg-white/80 shadow-[0_12px_32px_rgba(20,40,30,0.08)] ${card.tiltClass}`
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="relative flex size-2 shrink-0" aria-hidden="true">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald opacity-75" />
                            <span className="relative inline-flex size-2 rounded-full bg-emerald" />
                          </span>
                          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest/75">
                            {card.tag}
                          </p>
                        </div>
                        {isSmartMatch && (
                          <span className="rounded-full border border-emerald/30 bg-[#E7EFE9] px-2 py-0.5 text-[10px] font-semibold text-forest">
                            {smartMatch.wasteSaved}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 font-display text-lg text-foreground">{displayItem}</p>

                      <ol className="mt-2.5 space-y-1.5 text-xs xl:text-[13px]">
                        {displayOptions.map((opt, idx) => {
                          const style = ACTION_STYLE[opt.action] ?? {
                            dot: "bg-emerald",
                            badge: "border-emerald/30 bg-emerald/15 text-forest",
                          };
                          const isTopHighlighted = isSelected && idx === 0;

                          return (
                            <li
                              key={`${opt.num}-${opt.action}`}
                              className={`flex items-center justify-between gap-2 rounded-lg transition-colors ${isTopHighlighted
                                  ? "-mx-1.5 bg-emerald/12 px-1.5 py-1 ring-1 ring-emerald/30"
                                  : ""
                                }`}
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="font-semibold text-foreground/70">{opt.num}</span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
                                >
                                  <span className={`size-1.5 rounded-full ${style.dot}`} />
                                  {opt.action}
                                </span>
                              </span>
                              <span className="text-right text-muted-foreground">{opt.note}</span>
                            </li>
                          );
                        })}
                      </ol>

                      {isSelected && (
                        <div className="mt-3 border-t border-border/60 pt-2.5">
                          <Link
                            to="/map"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-emerald"
                          >
                            Find nearby <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      )}
                    </article>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Six next lives */}
      <section ref={nextLivesReveal.ref} className="container-page overflow-x-clip py-20 md:py-28">
        <div className="max-w-2xl">
          <EditorialHeading
            eyebrow="Reuse first"
            line1="Six possible futures."
            line2="We start with the best one."
            inView={nextLivesReveal.inView}
          />
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NEXT_LIVES.map((n, i) => {
            const isOpen = activeFuture === n.label;
            const toggleFuture = () =>
              setActiveFuture((prev) => (prev === n.label ? null : n.label));

            return (
              <div
                key={n.label}
                style={{ transitionDelay: `${i * 80}ms` }}
                className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${nextLivesReveal.inView
                    ? "translate-y-0 scale-100 opacity-100"
                    : "translate-y-7 scale-[0.97] opacity-0"
                  }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isOpen}
                  onClick={toggleFuture}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleFuture();
                    }
                  }}
                  className={`group flex h-full cursor-pointer flex-col justify-between rounded-3xl border p-7 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isOpen
                      ? "-translate-y-1 border-emerald/55 bg-[#E7EFE9] shadow-lift ring-1 ring-emerald/30"
                      : "border-border bg-paper shadow-soft hover:-translate-y-1.5 hover:border-emerald/45 hover:bg-[#E7EFE9]/70 hover:shadow-lift"
                    }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <n.icon className="size-6 text-emerald transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:scale-110" />
                      <span className="font-display text-sm text-muted-foreground transition-colors duration-300 group-hover:text-forest">
                        0{i + 1}
                      </span>
                    </div>
                    <p className="mt-6 font-display text-2xl text-foreground">{n.label}</p>
                    <p className="mt-1.5 text-sm text-muted-foreground">{n.text}</p>
                  </div>

                  {isOpen && (
                    <div className="mt-5 space-y-2 border-t border-emerald/25 pt-4 text-xs leading-relaxed">
                      <p className="font-medium text-forest">{n.example}</p>
                      <p className="text-muted-foreground">{n.tip}</p>
                      <div className="pt-1">
                        <Link
                          to="/map"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-semibold text-primary transition-colors hover:text-emerald"
                        >
                          Explore nearby <span aria-hidden="true">→</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pillars */}
      <section ref={pillarsReveal.ref} className="overflow-x-clip bg-forest-gradient text-forest-foreground">
        <div className="container-page py-20 md:py-28">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.4fr]">
            <div>
              <EditorialHeading
                eyebrow="Built on trust"
                line1="Honest information,"
                line2="or no information."
                inView={pillarsReveal.inView}
                headingClassName="text-forest-foreground"
              />
              <p
                className={`mt-5 text-forest-foreground/75 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] delay-[240ms] ${pillarsReveal.inView ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                  }`}
              >
                Resortify never invents prices, facilities or availability. What you see comes from
                verified partners, and we tell you when it was last confirmed.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {PILLARS.map((p, i) => (
                <div
                  key={p.title}
                  style={{ transitionDelay: `${i * 75}ms` }}
                  className={`transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${pillarsReveal.inView
                      ? "translate-y-0 scale-100 opacity-100"
                      : "translate-y-6 scale-[0.97] opacity-0"
                    }`}
                >
                  <div className="group h-full rounded-2xl border border-forest-foreground/10 bg-forest-foreground/[0.04] p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-emerald/45 hover:bg-forest-foreground/[0.08]">
                    <p.icon className="size-5 text-emerald transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-110" />
                    <p className="mt-4 font-semibold">{p.title}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-forest-foreground/70">
                      {p.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section ref={ctaReveal.ref} className="container-page overflow-x-clip py-20 md:py-28">
        <div
          className={`flex flex-col items-start justify-between gap-8 rounded-[2rem] border border-border bg-paper p-8 shadow-soft transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex-row md:items-center md:p-12 ${ctaReveal.inView
              ? "translate-y-0 scale-100 opacity-100"
              : "translate-y-7 scale-[0.98] opacity-0"
            }`}
        >
          <div className="max-w-xl">
            <h2 className="text-3xl font-semibold text-foreground md:text-4xl">
              Start with one item.
            </h2>
            <p className="mt-3 text-muted-foreground">
              Create a free account, report an item and see its best next life: sell, donate, repair
              or recycle, with pickups and QR tracking along the way.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="hero" size="xl">
              <Link to="/register">Join Resortify</Link>
            </Button>
            <Button asChild variant="soft" size="xl">
              <Link to="/features">See all features</Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
