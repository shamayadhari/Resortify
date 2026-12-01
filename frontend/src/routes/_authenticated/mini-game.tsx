import { createFileRoute } from "@tanstack/react-router";
import { Award, Check, Gamepad2, Lock, Trophy } from "lucide-react";
import { useEffect, useState } from "react";

import { EcoRunnerGame, getEcoRunnerStats, type EcoRunnerStats } from "@/components/app/EcoRunnerGame";
import { SproutGardenGame } from "@/components/app/SproutGardenGame";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/mini-game")({
  head: () => ({
    meta: [
      { title: "Eco-Runner Arcade — Resortify" },
      { name: "description", content: "Play Resortify Eco-Runner and unlock eco milestones." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MiniGamePage,
});

const MILESTONES_KEY = "resortify_eco_runner_milestones";
const POP_IN = "animate-[dash-pop-in_460ms_cubic-bezier(0.34,1.56,0.64,1)_both]";

const MILESTONE_BADGES = [
  { id: "sprout_sprinter", target: 100, icon: "🌱", title: "Sprout Sprinter", subtitle: "Score 100+ pts" },
  { id: "waste_dodger", target: 300, icon: "🦊", title: "Waste Dodger", subtitle: "Score 300+ pts" },
  { id: "circular_champion", target: 500, icon: "♻️", title: "Circular Champion", subtitle: "Score 500+ pts" },
] as const;

function readUnlockedMilestones(highScore: number): string[] {
  const earned = MILESTONE_BADGES.filter((m) => highScore >= m.target).map((m) => m.id);
  try {
    const raw = localStorage.getItem(MILESTONES_KEY);
    const saved = raw ? (JSON.parse(raw) as unknown) : [];
    const savedIds = Array.isArray(saved) ? saved.filter((v): v is string => typeof v === "string") : [];
    return Array.from(new Set([...savedIds, ...earned]));
  } catch {
    return earned;
  }
}

function saveUnlockedMilestones(ids: string[]): void {
  try {
    localStorage.setItem(MILESTONES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function MiniGamePage() {
  const [stats, setStats] = useState<EcoRunnerStats>(() => getEcoRunnerStats());
  const [unlockedIds, setUnlockedIds] = useState<string[]>(() => readUnlockedMilestones(stats.highScore));

  useEffect(() => {
    const next = readUnlockedMilestones(stats.highScore);
    setUnlockedIds(next);
    saveUnlockedMilestones(next);
  }, [stats.highScore]);

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10 md:py-12">
      <div className={POP_IN} style={{ animationDelay: "0ms" }}>
        <p className="eyebrow">ARCADE • Eco-Runner</p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">Sprout-Bot Dash</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Take a quick circular-economy break—leap over broken electronics, duck incoming smog drones, and collect
          bonus leaves for extra points.
        </p>
      </div>

      <div className="mt-6 space-y-6">
        <div className={POP_IN} style={{ animationDelay: "60ms" }}>
          <EcoRunnerGame onStatsChange={setStats} />
        </div>

        <div className={POP_IN} style={{ animationDelay: "120ms" }}>
          <SproutGardenGame />
        </div>

        <section
          className={cn("rounded-3xl border border-border bg-paper p-5 shadow-soft md:p-6", POP_IN)}
          style={{ animationDelay: "180ms" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-2xl bg-emerald/15 text-emerald">
                <Award className="size-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground">High Score &amp; Eco-Milestones</h2>
                <p className="text-xs text-muted-foreground">Local arcade progress saved in your browser</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-secondary/60 px-3.5 py-2 text-xs">
                <Trophy className="size-3.5 text-[#B8862D]" />
                <span className="text-muted-foreground">Personal Best</span>
                <span className="font-bold text-foreground tabular-nums">{stats.highScore} pts</span>
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-secondary/60 px-3.5 py-2 text-xs">
                <Gamepad2 className="size-3.5 text-emerald" />
                <span className="text-muted-foreground">Games Played</span>
                <span className="font-bold text-foreground tabular-nums">{stats.gamesPlayed}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {MILESTONE_BADGES.map((badge) => {
              const unlocked = unlockedIds.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border px-4 py-3 transition-all duration-200",
                    unlocked
                      ? "border-emerald/40 bg-emerald/10 shadow-sm"
                      : "border-border bg-secondary/35 opacity-75",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full border text-lg",
                      unlocked ? "border-emerald/40 bg-paper" : "border-border bg-secondary/70 grayscale",
                    )}
                    aria-hidden="true"
                  >
                    {badge.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{badge.title}</p>
                    <p className="text-xs text-muted-foreground">{badge.subtitle}</p>
                  </div>
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs",
                      unlocked ? "bg-emerald text-paper" : "bg-secondary text-muted-foreground",
                    )}
                    title={unlocked ? "Unlocked" : `Reach ${badge.target} points to unlock`}
                  >
                    {unlocked ? <Check className="size-3.5" /> : <Lock className="size-3" />}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
