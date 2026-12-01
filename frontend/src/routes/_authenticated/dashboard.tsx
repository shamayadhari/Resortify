import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  PackageCheck,
  Sparkles,
  Tag,
  Truck,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  EmptyState,
  ErrorNote,
  ItemThumb,
  Loading,
  Page,
  PageHeader,
  Panel,
  Pill,
  QueryView,
  Stat,
  VerificationBanner,
  useCatalog,
} from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/useAuth";
import { ITEM_STATUS, PICKUP_STATUS, dateLabel, kg } from "@/lib/format";
import { resolveApiAssetUrl } from "@/lib/config";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { analyticsApi, itemsApi, pickupsApi } from "@/services/domain.service";
import type { Summary } from "@/services/models";
import type { User } from "@/services/types";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Resortify" },
      { name: "description", content: "Your Resortify dashboard." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

const num = (v: unknown) => (typeof v === "number" ? v : 0);
const sum = (v: unknown) =>
  v && typeof v === "object"
    ? Object.values(v as Record<string, number>).reduce((a, b) => a + b, 0)
    : 0;
const at = (v: unknown, k: string) =>
  v && typeof v === "object" ? ((v as Record<string, number>)[k] ?? 0) : 0;

const DASH_POP = "animate-[dash-pop-in_460ms_cubic-bezier(0.34,1.56,0.64,1)_both]";

const ECO_TIPS = [
  "🌱 Tip of the day: Repairing 1 laptop saves ~190 kg of CO₂ (est.) — ready to give an item its next life?",
  "🔋 Tip of the day: Recycling old cables and chargers keeps valuable copper circulating in local industry.",
  "🪑 Tip of the day: Tightening one loose chair joint can add years of everyday use before recycling is needed.",
  "📱 Tip of the day: One working phone donated to an NGO can connect a student or local shelter.",
  "♻️ Tip of the day: Sorting e-waste by category helps verified recyclers recover up to ~3× more clean material.",
] as const;

function timeOfDayGreeting() {
  if (typeof window === "undefined") return "Welcome";
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function DailyEcoSpark() {
  const [tipIdx, setTipIdx] = useState(0);
  const tip = ECO_TIPS[tipIdx] ?? ECO_TIPS[0];

  return (
    <div
      className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgba(139,94,60,0.24)] border-l-4 border-l-[#8B5E3C] bg-[#F3ECE0] px-4 py-3 text-sm text-[#4E321E] shadow-soft ${DASH_POP} [animation-delay:50ms]`}
    >
      <p
        key={tipIdx}
        className="min-w-0 flex-1 font-medium leading-snug animate-[dash-pop-in_340ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
      >
        {tip}
      </p>
      <button
        type="button"
        onClick={() => setTipIdx((i) => (i + 1) % ECO_TIPS.length)}
        className="shrink-0 cursor-pointer rounded-full border border-[#C86D51]/35 bg-[#FBF9F4] px-3 py-1 text-xs font-semibold text-[#8B5E3C] transition-all duration-200 hover:scale-[1.03] hover:bg-[#C86D51]/12 hover:text-[#6F472B] active:scale-[0.96]"
      >
        Another note ✨
      </button>
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();
  const summary = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: analyticsApi.summary,
    refetchInterval: 60_000,
  });
  if (!user) return null;
  const firstName = user.name.split(" ")[0];
  const role = user.role as Role;
  const greeting = timeOfDayGreeting();

  return (
    <Page>
      <div className={DASH_POP}>
        <PageHeader
          eyebrow={`${greeting} · ${ROLE_LABELS[role]}`}
          title={role === "admin" ? "Platform overview" : `Welcome back, ${firstName}.`}
          subtitle={
            role === "citizen"
              ? "Let's give something a second life today — report an item, book a doorstep pickup, or swap locally."
              : role === "organization"
                ? "Your community drives, items, and pickups gathered in one warm workspace."
                : undefined
          }
        />
      </div>
      <DailyEcoSpark />
      <div className="mt-6 space-y-6">
        <VerificationBanner />
        {summary.isPending && <Loading rows={2} />}
        {summary.isError && (
          <ErrorNote error={summary.error} onRetry={() => void summary.refetch()} />
        )}
        {summary.data && <RoleBody role={role} s={summary.data} user={user} />}
      </div>
    </Page>
  );
}

function Stats({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

function Action({
  to,
  children,
  variant = "soft",
}: {
  to: string;
  children: ReactNode;
  variant?: "hero" | "soft";
}) {
  return (
    <Button
      asChild
      variant={variant}
      className="transition-all duration-200 hover:scale-[1.02] active:scale-[0.97]"
    >
      <Link to={to as "/dashboard"}>{children}</Link>
    </Button>
  );
}

function RoleBody({ role, s, user }: { role: Role; s: Summary; user: User }) {
  switch (role) {
    case "citizen":
    case "organization":
      return <CitizenBody s={s} user={user} org={role === "organization"} />;
    case "collection_partner":
      return (
        <>
          <Stats>
            <Stat
              label="Open pickups near you"
              value={num(s.openPickups)}
              hint={user.address?.city ? `In ${user.address.city}` : "Add your city to filter"}
            />
            <Stat
              label="Active jobs"
              value={
                at(s.pickups, "accepted") + at(s.pickups, "on_the_way") + at(s.pickups, "collected")
              }
            />
            <Stat label="Delivered" value={at(s.pickups, "delivered")} />
            <Stat label="Drives claimed" value={sum(s.drives)} />
          </Stats>
          <div className="flex flex-wrap gap-3">
            <Action to="/pickups" variant="hero">
              Find pickups <ArrowRight />
            </Action>
            <Action to="/drives">Collection drives</Action>
            <Action to="/facilities">Collection points</Action>
          </div>
        </>
      );
    case "recycler":
      return (
        <>
          <Stats>
            <Stat label="Waiting to be weighed" value={num(s.incoming)} />
            <Stat label="Weighed, to process" value={num(s.received)} />
            <Stat label="Items recycled" value={num(s.processed)} />
            <Stat label="Recycled weight" value={kg(num(s.processedKg))} />
          </Stats>
          <div className="flex flex-wrap gap-3">
            <Action to="/recycler" variant="hero">
              Open recycling desk <ArrowRight />
            </Action>
            <Action to="/facilities">My facilities ({num(s.facilities)})</Action>
            <Action to="/prices">My rates</Action>
          </div>
        </>
      );
    case "scrap_dealer":
      return (
        <>
          <Stats>
            <Stat label="Pending offers" value={at(s.offers, "pending")} />
            <Stat label="Accepted offers" value={at(s.offers, "accepted")} />
            <Stat
              label="Rates published"
              value={num(s.rates)}
              hint="Two dealers in a city set the local average"
            />
            <Stat label="Listings in your city" value={num(s.listingsInCity)} />
          </Stats>
          <div className="flex flex-wrap gap-3">
            <Action to="/marketplace" variant="hero">
              Browse marketplace <ArrowRight />
            </Action>
            <Action to="/prices">Publish rates</Action>
            <Action to="/facilities">My facilities ({num(s.facilities)})</Action>
          </div>
        </>
      );
    case "ngo":
      return (
        <>
          <Stats>
            <Stat label="New offers" value={at(s.donations, "pledged")} />
            <Stat label="Accepted, awaiting handover" value={at(s.donations, "accepted")} />
            <Stat label="Received" value={at(s.donations, "received")} />
            <Stat label="Open needs" value={num(s.openNeeds)} />
          </Stats>
          <div className="flex flex-wrap gap-3">
            <Action to="/donations" variant="hero">
              Manage donations <ArrowRight />
            </Action>
            <Action to="/facilities">My locations</Action>
          </div>
        </>
      );
    case "admin":
      return <AdminBody s={s} />;
  }
}

function profileChecklist(user: User) {
  return [
    { label: "Add a profile photo", done: !!user.avatarUrl },
    { label: "Add a phone number", done: !!user.phone },
    { label: "Add your city and PIN code", done: !!user.address?.city && !!user.address?.pincode },
  ];
}

function CitizenBody({ s, user, org }: { s: Summary; user: User; org: boolean }) {
  const items = useQuery({
    queryKey: ["items", "recent"],
    queryFn: () => itemsApi.list({ limit: 4 }),
  });
  const pickups = useQuery({
    queryKey: ["pickups", "active"],
    queryFn: () => pickupsApi.list({ limit: 4 }),
  });
  const { label } = useCatalog();
  const checklist = profileChecklist(user);
  const done = checklist.filter((c) => c.done).length;
  const active =
    pickups.data?.items.filter((p) => !["delivered", "cancelled"].includes(p.status)) ?? [];

  const activePickupsCount =
    at(s.pickups, "requested") +
    at(s.pickups, "accepted") +
    at(s.pickups, "on_the_way") +
    at(s.pickups, "collected");

  return (
    <>
      <Stats>
        <div className={`${DASH_POP} [animation-delay:100ms]`}>
          <Stat
            label="Items shared"
            value={sum(s.items)}
            icon={<PackageCheck className="size-4" />}
            className="border-l-4 border-l-forest"
            badgeClassName="bg-emerald/15 text-forest"
          />
        </div>
        <div className={`${DASH_POP} [animation-delay:150ms]`}>
          <Stat
            label="Active pickups"
            value={activePickupsCount}
            icon={<Truck className="size-4" />}
            className="border-l-4 border-l-[#8B5E3C]"
            badgeClassName="bg-[#F3ECE0] text-[#8B5E3C]"
          />
        </div>
        <div className={`${DASH_POP} [animation-delay:200ms]`}>
          <Stat
            label="Active listings"
            value={num(s.activeListings)}
            icon={<Tag className="size-4" />}
            className="border-l-4 border-l-[#C86D51]"
            badgeClassName="bg-[#C86D51]/15 text-[#9C442B]"
          />
        </div>
        <div className={`${DASH_POP} [animation-delay:250ms]`}>
          {org ? (
            <Stat
              label="Community drives"
              value={sum(s.drives)}
              icon={<Sparkles className="size-4" />}
              className="border-l-4 border-l-[#D49A3A]"
              badgeClassName="bg-[#D49A3A]/18 text-[#8A5B14]"
            />
          ) : (
            <Stat
              label="Green points"
              value={num(s.points)}
              icon={<Sparkles className="size-4" />}
              className="border-l-4 border-l-[#D49A3A]"
              badgeClassName="bg-[#D49A3A]/18 text-[#8A5B14]"
            />
          )}
        </div>
      </Stats>

      <div className={`flex flex-wrap gap-3 ${DASH_POP} [animation-delay:300ms]`}>
        <Action to="/items/new" variant="hero">
          Scan or share an item <ArrowRight />
        </Action>
        <Action to="/pickups">Book a pickup</Action>
        <Action to="/map">Browse local recyclers</Action>
        {org && <Action to="/drives">Organize a drive</Action>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className={`${DASH_POP} [animation-delay:350ms]`}>
          <Panel
            title="Recent items"
            description="Things you've reported or listed lately"
            actions={
              <Link to="/items" className="text-sm font-semibold text-[#8B5E3C] hover:underline">
                See all
              </Link>
            }
          >
            <QueryView
              query={items}
              empty={(d) =>
                d.items.length === 0 ? (
                  <EmptyState
                    title="Your shelf is open"
                    icon={
                      <div className="grid size-12 place-items-center rounded-2xl border border-[#8B5E3C]/30 bg-[#F3ECE0] text-[#8B5E3C] shadow-soft animate-[dash-float_4.5s_ease-in-out_infinite]">
                        <PackageCheck className="size-6 text-[#8B5E3C]" />
                      </div>
                    }
                    action={
                      <Action to="/items/new" variant="hero">
                        Share your first item
                      </Action>
                    }
                  >
                    Snap a quick photo or jot down one household item — we'll help match it with repairers, NGOs, or recyclers.
                  </EmptyState>
                ) : null
              }
            >
              {(d) => (
                <ul className="divide-y divide-[rgba(139,94,60,0.16)]">
                  {d.items.map((i) => (
                    <li key={i._id}>
                      <Link
                        to="/items/$itemId"
                        params={{ itemId: i._id }}
                        className="flex items-center gap-4 py-3 hover:opacity-90"
                      >
                        <ItemThumb
                          url={resolveApiAssetUrl(i.images[0]?.url)}
                          alt=""
                          className="size-12"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-foreground">{i.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {label(i.category)} · {kg(i.weightKg)}
                          </p>
                        </div>
                        <Pill tone={ITEM_STATUS[i.status].tone}>{ITEM_STATUS[i.status].label}</Pill>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </QueryView>
          </Panel>
        </div>

        <div className="space-y-6">
          <div className={`${DASH_POP} [animation-delay:400ms]`}>
            <Panel title="Pickups on the calendar" description="Upcoming doorstep handovers">
              <QueryView
                query={pickups}
                empty={() =>
                  active.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[rgba(139,94,60,0.28)] bg-[#F3ECE0]/50 px-4 py-5 text-sm text-[#5C3B22]">
                      No pickups booked right now — schedule one whenever your box is ready.
                    </p>
                  ) : null
                }
              >
                {() => (
                  <ul className="space-y-3">
                    {active.map((p) => (
                      <li key={p._id}>
                        <Link
                          to="/pickups/$pickupId"
                          params={{ pickupId: p._id }}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(139,94,60,0.22)] px-4 py-3 transition-colors hover:bg-[#F3ECE0]/60"
                        >
                          <span className="text-sm font-medium">
                            {dateLabel(p.preferredDate)} · {p.items.length || "Recurring"}{" "}
                            {p.items.length ? "item(s)" : "pickup"}
                          </span>
                          <Pill tone={PICKUP_STATUS[p.status].tone}>
                            {PICKUP_STATUS[p.status].label}
                          </Pill>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </QueryView>
            </Panel>
          </div>

          {done < checklist.length && (
            <div className={`${DASH_POP} [animation-delay:450ms]`}>
              <Panel
                title="A quick finishing touch"
                description="Helps couriers & neighbours find you"
                className="border-l-4 border-l-[#C86D51]"
                actions={
                  <span className="rounded-full bg-[#F3ECE0] px-2.5 py-0.5 text-xs font-bold text-[#8B5E3C] tabular-nums">
                    {done}/{checklist.length}
                  </span>
                }
              >
                <Progress value={(done / checklist.length) * 100} className="h-2 bg-[#F3ECE0]" />
                <ul className="mt-4 space-y-1">
                  {checklist.map((i) => (
                    <li key={i.label}>
                      <Link
                        to="/profile"
                        className="group -mx-2.5 flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-sm transition-all duration-200 hover:translate-x-1 hover:bg-[#F3ECE0]/80"
                      >
                        {i.done ? (
                          <CheckCircle2 className="size-5 shrink-0 text-[#C86D51]" />
                        ) : (
                          <Circle className="size-5 shrink-0 text-[#8B5E3C]/45 transition-colors group-hover:text-[#C86D51]" />
                        )}
                        <span
                          className={i.done ? "text-muted-foreground line-through" : "text-foreground"}
                        >
                          {i.label}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-muted-foreground">
                  Adding your city and PIN code helps us pair you with nearby collectors, dealers, and NGOs without extra typing later.
                </p>
                <Button
                  asChild
                  variant="hero"
                  className="mt-4 transition-all duration-200 hover:scale-[1.02] active:scale-[0.97]"
                >
                  <Link to="/profile">
                    Update profile <ArrowRight />
                  </Link>
                </Button>
              </Panel>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function AdminBody({ s }: { s: Summary }) {
  const q = useQuery({ queryKey: ["analytics", "platform"], queryFn: analyticsApi.platform });
  return (
    <>
      <Stats>
        <Stat label="Partners awaiting verification" value={num(s.pendingPartners)} />
        <Stat label="Unverified facilities" value={num(s.unverifiedFacilities)} />
        <Stat label="Reported posts" value={num(s.reportedPosts)} />
        <Stat label="Users" value={num(s.users)} />
      </Stats>
      <div className="flex flex-wrap gap-3">
        <Action to="/admin/users" variant="hero">
          Review partners <ArrowRight />
        </Action>
        <Action to="/admin/facilities">Verify facilities</Action>
        <Action to="/admin/moderation">Moderation & inbox</Action>
      </div>
      <QueryView query={q}>
        {(d) => (
          <>
            <Stats>
              <Stat label="Items reported" value={d.totals.items} hint={kg(d.totals.weightKg)} />
              <Stat
                label="Recovered"
                value={kg(d.totals.recoveredKg)}
                hint="Recycled, donated or sold"
              />
              <Stat
                label="CO₂ avoided (estimate)"
                value={`${d.totals.co2KgAvoidedEstimate.toLocaleString("en-IN")} kg`}
              />
              <Stat label="Verified facilities" value={d.totals.verifiedFacilities} />
            </Stats>
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Items reported per month">
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={d.monthlyItems} margin={{ left: -20, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="month" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="value"
                      name="Items"
                      stroke="var(--color-chart-1)"
                      strokeWidth={2.5}
                      dot
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Panel>
              <Panel title="Items by category">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart
                    data={d.byCategory.slice(0, 8)}
                    margin={{ left: -20, right: 8, top: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis
                      dataKey="label"
                      fontSize={10}
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar
                      dataKey="count"
                      name="Items"
                      fill="var(--color-chart-3)"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Panel>
              <Panel title="Pickups per month">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={d.monthlyPickups} margin={{ left: -20, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="month" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar
                      dataKey="value"
                      name="Pickups"
                      fill="var(--color-chart-2)"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Panel>
              <Panel title="Top recyclers by weight">
                {d.topRecyclers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recycled items yet.</p>
                ) : (
                  <ol className="space-y-2 text-sm">
                    {d.topRecyclers.map((r, i) => (
                      <li key={i} className="flex justify-between">
                        <span>
                          {i + 1}. {r.name ?? "Unknown"}
                        </span>
                        <span className="font-semibold">
                          {kg(r.kg)} · {r.n} items
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            </div>
            <p className="text-xs text-muted-foreground">{d.note}</p>
          </>
        )}
      </QueryView>
    </>
  );
}
