import { RotateCcw, Sparkles, Timer, Trophy, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const BEST_SCORE_KEY = "resortify_bindrop_best";
const ROUND_SECONDS = 45;
const CANVAS_HEIGHT = 272;
const BIN_HEIGHT = 60;
const CATCH_Y = CANVAS_HEIGHT - BIN_HEIGHT - 8;

type BinIndex = 0 | 1 | 2;
type GamePhase = "idle" | "running" | "finished";

interface BinDef {
  index: BinIndex;
  keyHint: string;
  label: string;
  shortLabel: string;
  icon: string;
  accent: string;
  tint: string;
}

const BINS: readonly BinDef[] = [
  {
    index: 0,
    keyHint: "1",
    label: "Reuse / Repair",
    shortLabel: "Reuse",
    icon: "🔧",
    accent: "#8B5E3C",
    tint: "#F4EBE1",
  },
  {
    index: 1,
    keyHint: "2",
    label: "Donate",
    shortLabel: "Donate",
    icon: "🎁",
    accent: "#2E7D5B",
    tint: "#E5F2EA",
  },
  {
    index: 2,
    keyHint: "3",
    label: "Recycle",
    shortLabel: "Recycle",
    icon: "♻️",
    accent: "#113C2B",
    tint: "#E2ECE7",
  },
] as const;

interface DropTemplate {
  name: string;
  icon: string;
  bin: BinIndex;
  hint: string;
  isGem?: boolean;
}

const ITEMS: readonly DropTemplate[] = [
  {
    name: "Old Phone",
    icon: "📱",
    bin: 2,
    hint: "Old phones & copper wire shine in Recycling!",
  },
  {
    name: "Aluminum Can",
    icon: "🥫",
    bin: 2,
    hint: "Aluminum cans recycle endlessly — toss them in Recycle!",
  },
  {
    name: "Copper Wire",
    icon: "🔌",
    bin: 2,
    hint: "Old phones & copper wire shine in Recycling!",
  },
  {
    name: "Glass Jar",
    icon: "🫙",
    bin: 0,
    hint: "Glass jars & broken lamps fit Reuse / Repair!",
  },
  {
    name: "Broken Lamp",
    icon: "💡",
    bin: 0,
    hint: "Broken lamps & small appliances can often be Repaired or Reused!",
  },
  {
    name: "Cracked Kettle",
    icon: "🫖",
    bin: 0,
    hint: "Repairable household gear belongs in Reuse / Repair!",
  },
  {
    name: "Torn Hoodie",
    icon: "🧥",
    bin: 1,
    hint: "Clean hoodies & wearable textiles fit Donate or Reuse!",
  },
  {
    name: "Story Books",
    icon: "📚",
    bin: 1,
    hint: "Books and working gear love a second home in Donate!",
  },
  {
    name: "Working Radio",
    icon: "📻",
    bin: 1,
    hint: "Working electronics pass straight to someone new in Donate!",
  },
];

const GEM_ITEM: DropTemplate = {
  name: "Eco-Gem",
  icon: "💎",
  bin: 1,
  hint: "Bonus Eco-Gems count in any bin!",
  isGem: true,
};

interface ActiveDrop {
  template: DropTemplate;
  x: number;
  y: number;
  targetX: number;
  speed: number;
  fastDrop: boolean;
  swayPhase: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface PopLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

function readBestScore(): number {
  try {
    const raw = localStorage.getItem(BEST_SCORE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function multiplierForStreak(streak: number): number {
  if (streak >= 5) return 3;
  if (streak >= 2) return 2;
  return 1;
}

function playSound(
  audioRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  freqs: number[],
  duration = 0.065,
  type: OscillatorType = "triangle",
  gainLevel = 0.04,
): void {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioRef.current) {
      audioRef.current = new AudioCtx();
    }
    const ctx = audioRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + idx * (duration * 0.75));
      gain.gain.setValueAtTime(gainLevel, now + idx * (duration * 0.75));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * (duration * 0.75) + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * (duration * 0.75));
      osc.stop(now + idx * (duration * 0.75) + duration + 0.01);
    });
  } catch {
    // Optional sound effects
  }
}

function pickNextDrop(elapsed: number, activeBin: BinIndex, width: number): ActiveDrop {
  const isGem = Math.random() < 0.14;
  let template: DropTemplate;
  if (isGem) {
    template = GEM_ITEM;
  } else {
    const idx = Math.floor(Math.random() * ITEMS.length);
    template = ITEMS[idx]!;
  }

  const colW = width / 3;
  const targetX = activeBin * colW + colW / 2;
  const ramp = 1 + (elapsed / ROUND_SECONDS) * 0.85;
  const baseSpeed = 94 * ramp + Math.random() * 24;

  return {
    template,
    x: targetX,
    y: 26,
    targetX,
    speed: baseSpeed,
    fastDrop: false,
    swayPhase: Math.random() * Math.PI * 2,
  };
}

export function BinDropGame() {
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => readBestScore());
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [activeBin, setActiveBin] = useState<BinIndex>(1);
  const [hint, setHint] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [binPulse, setBinPulse] = useState<{ bin: BinIndex; ok: boolean } | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const gameRef = useRef({
    width: 680,
    phase: "idle" as GamePhase,
    elapsed: 0,
    score: 0,
    bestScore: readBestScore(),
    streak: 0,
    activeBin: 1 as BinIndex,
    drop: null as ActiveDrop | null,
    particles: [] as BurstParticle[],
    labels: [] as PopLabel[],
    binBounce: [0, 0, 0] as [number, number, number],
  });

  const focusArena = useCallback(() => {
    sectionRef.current?.focus({ preventScroll: true });
  }, []);

  const startRound = useCallback(() => {
    const g = gameRef.current;
    g.phase = "running";
    g.elapsed = 0;
    g.score = 0;
    g.streak = 0;
    g.activeBin = 1;
    g.particles = [];
    g.labels = [];
    g.binBounce = [0, 0, 0];
    g.drop = pickNextDrop(0, 1, g.width);

    setPhase("running");
    setScore(0);
    setStreak(0);
    setTimeLeft(ROUND_SECONDS);
    setActiveBin(1);
    setHint(null);
    setBinPulse(null);
    focusArena();
    playSound(audioRef, mutedRef.current, [440, 587], 0.06, "triangle", 0.035);
  }, [focusArena]);

  const selectBin = useCallback((bin: BinIndex, triggerFastDrop: boolean) => {
    const g = gameRef.current;
    g.activeBin = bin;
    setActiveBin(bin);

    const colW = g.width / 3;
    if (g.drop) {
      g.drop.targetX = bin * colW + colW / 2;
      if (triggerFastDrop) {
        g.drop.fastDrop = true;
      }
    }
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
    ) {
      return;
    }

    if (e.key === "1") {
      e.preventDefault();
      if (gameRef.current.phase !== "running") startRound();
      else selectBin(0, true);
    } else if (e.key === "2") {
      e.preventDefault();
      if (gameRef.current.phase !== "running") startRound();
      else selectBin(1, true);
    } else if (e.key === "3") {
      e.preventDefault();
      if (gameRef.current.phase !== "running") startRound();
      else selectBin(2, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (gameRef.current.phase === "running") {
        const next = Math.max(0, gameRef.current.activeBin - 1) as BinIndex;
        selectBin(next, false);
      }
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (gameRef.current.phase === "running") {
        const next = Math.min(2, gameRef.current.activeBin + 1) as BinIndex;
        selectBin(next, false);
      }
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updateSize = () => {
      const w = Math.max(300, Math.floor(container.clientWidth));
      gameRef.current.width = w;
      if (gameRef.current.drop) {
        const colW = w / 3;
        gameRef.current.drop.targetX = gameRef.current.activeBin * colW + colW / 2;
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const g = gameRef.current;
      const w = g.width;
      const colW = w / 3;

      for (let i = 0; i < 3; i++) {
        g.binBounce[i] = Math.max(0, g.binBounce[i]! - dt * 5);
      }

      if (g.phase === "running") {
        g.elapsed += dt;
        const remaining = Math.max(0, Math.ceil(ROUND_SECONDS - g.elapsed));
        setTimeLeft(remaining);

        if (g.elapsed >= ROUND_SECONDS) {
          g.phase = "finished";
          setPhase("finished");
          if (g.score > g.bestScore) {
            g.bestScore = g.score;
            saveBestScore(g.score);
            setBestScore(g.score);
          }
          playSound(audioRef, mutedRef.current, [523, 659, 784], 0.09, "triangle", 0.04);
        } else if (g.drop) {
          const d = g.drop;
          d.swayPhase += dt * 4;
          d.targetX = g.activeBin * colW + colW / 2;
          d.x += (d.targetX - d.x) * Math.min(1, dt * (d.fastDrop ? 22 : 13));
          d.y += (d.fastDrop ? 860 : d.speed) * dt;

          if (d.y >= CATCH_Y) {
            const caughtInBin = g.activeBin;
            const correct = Boolean(d.template.isGem) || caughtInBin === d.template.bin;
            const bx = caughtInBin * colW + colW / 2;

            if (correct) {
              const mult = multiplierForStreak(g.streak);
              const pts = d.template.isGem ? 25 : 15 * mult;
              g.streak += 1;
              g.score += pts;
              g.binBounce[caughtInBin] = 1;
              setStreak(g.streak);
              setScore(g.score);
              setHint(null);
              setBinPulse({ bin: caughtInBin, ok: true });

              if (g.score > g.bestScore) {
                g.bestScore = g.score;
                saveBestScore(g.score);
                setBestScore(g.score);
              }

              g.labels.push({
                x: bx,
                y: CATCH_Y - 10,
                text: d.template.isGem ? "+25 GEM!" : mult > 1 ? `+${pts} (${mult}x)` : `+${pts}`,
                color: d.template.isGem ? "#B8862D" : "#113C2B",
                life: 0.85,
              });

              for (let p = 0; p < 10; p++) {
                const angle = (p / 10) * Math.PI * 2;
                const spd = 45 + Math.random() * 70;
                g.particles.push({
                  x: bx,
                  y: CATCH_Y,
                  vx: Math.cos(angle) * spd,
                  vy: Math.sin(angle) * spd - 35,
                  life: 0.45,
                  maxLife: 0.45,
                  color: d.template.isGem ? "#C9A24D" : p % 2 === 0 ? "#2E7D5B" : "#8B5E3C",
                  size: 3.5,
                });
              }

              playSound(
                audioRef,
                mutedRef.current,
                d.template.isGem ? [659, 880, 1046] : [523, 659],
                0.055,
                "triangle",
                0.04,
              );
            } else {
              g.streak = 0;
              g.binBounce[caughtInBin] = 0.6;
              setStreak(0);
              setHint(d.template.hint);
              setBinPulse({ bin: caughtInBin, ok: false });
              g.labels.push({
                x: bx,
                y: CATCH_Y - 10,
                text: `→ ${BINS[d.template.bin]!.shortLabel}`,
                color: "#8B5E3C",
                life: 0.9,
              });
              playSound(audioRef, mutedRef.current, [240, 195], 0.08, "sine", 0.035);
            }

            g.drop = pickNextDrop(g.elapsed, g.activeBin, w);
          }
        }
      }

      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 200 * dt;
        p.life -= dt;
        if (p.life <= 0) g.particles.splice(i, 1);
      }

      for (let i = g.labels.length - 1; i >= 0; i--) {
        const lbl = g.labels[i]!;
        lbl.y -= 34 * dt;
        lbl.life -= dt;
        if (lbl.life <= 0) g.labels.splice(i, 1);
      }

      drawBinDropCanvas(canvasRef.current, g);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const mult = multiplierForStreak(streak);

  return (
    <section
      ref={sectionRef}
      data-arcade-game="bindrop"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsFocused(false);
        }
      }}
      className="rounded-3xl border border-border bg-paper p-5 shadow-soft outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-emerald/50 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-2xl bg-[#8B5E3C] text-base text-[#FBF9F4] shadow-sm">
            ♻️
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">Bin-Drop Reflex</h2>
              <span className="rounded-full bg-[#8B5E3C]/12 px-2 py-0.5 text-[11px] font-semibold text-[#6F472B]">
                45s Catcher
              </span>
              {mult > 1 && phase === "running" && (
                <span className="rounded-full bg-emerald px-2 py-0.5 text-[11px] font-bold text-paper animate-[auth-pop-in_240ms_cubic-bezier(0.34,1.56,0.64,1)]">
                  ×{mult} Streak
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Steer or tap the matching bin before each item lands — grab 💎 Eco-Gems for +25.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {phase === "running" && (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-xs font-bold text-paper tabular-nums">
                {score} pts
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums",
                  timeLeft <= 10
                    ? "border-[#D96B43]/50 bg-[#D96B43]/15 text-[#9C3E1E]"
                    : "border-border bg-secondary/70 text-foreground",
                )}
              >
                <Timer className="size-3.5" />
                {timeLeft}s
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-3 py-1 text-xs font-semibold text-foreground tabular-nums">
            <Trophy className="size-3.5 text-[#B8862D]" />
            HI {Math.max(bestScore, score)}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute Bin-Drop sounds" : "Mute Bin-Drop sounds"}
            title={muted ? "Unmute sounds" : "Mute sounds"}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
          </button>
        </div>
      </div>

      <div className="mt-4">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-2xl border border-[#8B5E3C]/25 bg-[#FBF9F4] select-none"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              focusArena();
              if (phase !== "running") return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = e.clientX - rect.left;
              const lane = Math.min(2, Math.max(0, Math.floor((relX / rect.width) * 3))) as BinIndex;
              selectBin(lane, true);
            }}
            className="block h-[272px] w-full cursor-pointer touch-manipulation"
          />

          {phase === "idle" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FBF9F4]/72 px-4 text-center backdrop-blur-[1.5px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B5E3C]/12 px-3 py-1 text-[11px] font-semibold text-[#6F472B]">
                <Sparkles className="size-3" /> 45-Second Sorting Reflex
              </span>
              <p className="mt-2 max-w-md text-xs text-muted-foreground">
                Catch falling phones, jars, lamps, and clothes in the matching bin. Click a bin or press{" "}
                <strong className="text-foreground">1 / 2 / 3</strong> or <strong className="text-foreground">← / →</strong>.
              </p>
              <button
                type="button"
                onClick={startRound}
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-forest px-5 py-2 text-xs font-semibold text-paper shadow-sm transition-all duration-200 hover:scale-[1.03] active:scale-[0.96]"
              >
                Play Bin-Drop
              </button>
            </div>
          )}

          {phase === "finished" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FBF9F4]/85 px-4 text-center backdrop-blur-[2px]">
              <p className="font-mono text-xs font-bold tracking-[0.2em] text-[#8B5E3C] uppercase">
                Round Complete
              </p>
              <p className="mt-1 text-2xl font-bold text-forest tabular-nums">{score} pts</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Best Score: <strong className="text-foreground">{Math.max(bestScore, score)} pts</strong>
              </p>
              <button
                type="button"
                onClick={startRound}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-forest px-5 py-2 text-xs font-semibold text-paper shadow-sm transition-all duration-200 hover:scale-[1.03] active:scale-[0.96]"
              >
                <RotateCcw className="size-3.5" /> Play again
              </button>
            </div>
          )}
        </div>

        {/* Interactive Tactile Bin Buttons */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {BINS.map((b) => {
            const active = activeBin === b.index;
            const pulsing = binPulse?.bin === b.index;
            return (
              <button
                key={b.index}
                type="button"
                onClick={() => {
                  focusArena();
                  if (phase !== "running") {
                    startRound();
                  } else {
                    selectBin(b.index, true);
                  }
                }}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all duration-150 hover:scale-[1.02] active:scale-[0.96]",
                  active
                    ? "border-forest bg-forest text-paper shadow-sm"
                    : "border-border bg-secondary/55 text-foreground hover:bg-secondary",
                  pulsing && !binPulse.ok && "animate-[eco-shake_320ms_ease-in-out]",
                )}
              >
                <span aria-hidden="true">{b.icon}</span>
                <span className="truncate">{b.label}</span>
                <kbd
                  className={cn(
                    "hidden rounded px-1.5 py-0.5 font-mono text-[10px] sm:inline-block",
                    active ? "bg-paper/20 text-paper" : "bg-paper text-muted-foreground",
                  )}
                >
                  {b.keyHint}
                </kbd>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex min-h-5 flex-wrap items-center justify-between gap-2 text-xs">
          {hint ? (
            <p className="font-medium text-[#6F472B] animate-[auth-pop-in_240ms_cubic-bezier(0.34,1.56,0.64,1)]">
              💡 {hint}
            </p>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              {isFocused
                ? "Keyboard active: 1 / 2 / 3 to drop or ← / → to steer"
                : "Click a bin or focus this card to use 1 / 2 / 3 & ← / →"}
            </span>
          )}
          <span className="text-[11px] text-muted-foreground tabular-nums">
            Streak: <strong className="text-foreground">{streak}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}

function drawBinDropCanvas(
  canvas: HTMLCanvasElement | null,
  g: {
    width: number;
    phase: GamePhase;
    score: number;
    activeBin: BinIndex;
    drop: ActiveDrop | null;
    particles: BurstParticle[];
    labels: PopLabel[];
    binBounce: [number, number, number];
  },
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = g.width;
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(CANVAS_HEIGHT * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Cream arena backdrop (#FBF9F4)
  ctx.fillStyle = "#FBF9F4";
  ctx.fillRect(0, 0, w, CANVAS_HEIGHT);

  const colW = w / 3;

  // Subtle lane guides
  ctx.strokeStyle = "rgba(139, 94, 60, 0.14)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * colW, 12);
    ctx.lineTo(i * colW, CATCH_Y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Active lane soft highlight column
  const activeColX = g.activeBin * colW;
  ctx.fillStyle = "rgba(17, 60, 43, 0.045)";
  ctx.fillRect(activeColX + 6, 8, colW - 12, CATCH_Y - 12);

  // Walnut floor strip
  ctx.strokeStyle = "#8B5E3C";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, CANVAS_HEIGHT - BIN_HEIGHT - 2);
  ctx.lineTo(w, CANVAS_HEIGHT - BIN_HEIGHT - 2);
  ctx.stroke();

  // Three bins along the bottom
  BINS.forEach((bin, i) => {
    const pad = 8;
    const bx = i * colW + pad;
    const bw = colW - pad * 2;
    const bounce = Math.sin(g.binBounce[i]! * Math.PI) * 5;
    const by = CANVAS_HEIGHT - BIN_HEIGHT + 4 - bounce;
    const bh = BIN_HEIGHT - 10;
    const isActive = g.activeBin === i;

    ctx.save();
    ctx.fillStyle = isActive ? "#113C2B" : bin.tint;
    ctx.strokeStyle = isActive ? "#113C2B" : bin.accent;
    ctx.lineWidth = isActive ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    // Bin rim indicator
    if (isActive) {
      ctx.fillStyle = "#6E9E75";
      ctx.beginPath();
      ctx.roundRect(bx + 12, by - 4, bw - 24, 5, 3);
      ctx.fill();
    }

    ctx.textAlign = "center";
    ctx.font = "16px sans-serif";
    ctx.fillText(bin.icon, bx + bw / 2, by + 22);
    ctx.font = "bold 11px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isActive ? "#FBF9F4" : "#113C2B";
    ctx.fillText(w < 460 ? bin.shortLabel : bin.label, bx + bw / 2, by + 39);
    ctx.restore();
  });

  // Falling item
  if (g.drop && g.phase === "running") {
    const d = g.drop;
    const sway = d.fastDrop ? 0 : Math.sin(d.swayPhase) * 4;
    const ix = d.x + sway;
    const iy = d.y;

    ctx.save();
    const pillW = Math.min(138, Math.max(96, d.template.name.length * 7.2 + 42));
    const pillH = 34;

    if (d.template.isGem) {
      ctx.fillStyle = "rgba(201, 162, 77, 0.22)";
      ctx.beginPath();
      ctx.roundRect(ix - pillW / 2 - 4, iy - pillH / 2 - 4, pillW + 8, pillH + 8, 20);
      ctx.fill();
    }

    ctx.fillStyle = d.template.isGem ? "#FFF8E1" : "#FFFFFF";
    ctx.strokeStyle = d.template.isGem ? "#C9A24D" : "#8B5E3C";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(ix - pillW / 2, iy - pillH / 2, pillW, pillH, 17);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "15px sans-serif";
    ctx.fillText(d.template.icon, ix - pillW / 2 + 18, iy + 0.5);

    ctx.textAlign = "left";
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#113C2B";
    ctx.fillText(d.template.name, ix - pillW / 2 + 32, iy + 0.5);
    ctx.restore();
  }

  // Particles & pop labels
  for (const p of g.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }

  for (const lbl of g.labels) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, lbl.life * 1.4));
    ctx.textAlign = "center";
    ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = lbl.color;
    ctx.fillText(lbl.text, lbl.x, lbl.y);
    ctx.restore();
  }
}
