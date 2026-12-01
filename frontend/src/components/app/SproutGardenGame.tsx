import { Droplets, Eraser, Sprout, Trophy, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const GARDEN_STATS_KEY = "resortify_garden_stats";
const CANVAS_HEIGHT = 276;

type SeedType = "sprout" | "daisy" | "clover" | "berry";
type GrowthStage = 0 | 1 | 2 | 3; // 0: Seed, 1: Sprout, 2: Bud, 3: Blooming

interface SeedDef {
  type: SeedType;
  label: string;
  icon: string;
  petalColor: string;
  centerColor: string;
  leafColor: string;
  badgeBg: string;
}

const SEEDS: readonly SeedDef[] = [
  {
    type: "sprout",
    label: "Sprout",
    icon: "🌱",
    petalColor: "#5EA872",
    centerColor: "#DFF2E4",
    leafColor: "#3D7A52",
    badgeBg: "bg-[#E4F2E7] border-[#6E9E75]/50 text-[#113C2B]",
  },
  {
    type: "daisy",
    label: "Daisy",
    icon: "🌼",
    petalColor: "#FFF8E1",
    centerColor: "#E8BC4B",
    leafColor: "#4D9464",
    badgeBg: "bg-[#FBF3D9] border-[#C9A24D]/50 text-[#6F472B]",
  },
  {
    type: "clover",
    label: "Clover",
    icon: "🍀",
    petalColor: "#4D9E6B",
    centerColor: "#9AE0AE",
    leafColor: "#2E7D5B",
    badgeBg: "bg-[#E1F1E8] border-[#4D9E6B]/50 text-[#113C2B]",
  },
  {
    type: "berry",
    label: "Berry",
    icon: "🍓",
    petalColor: "#D96B52",
    centerColor: "#F9D276",
    leafColor: "#3D7A52",
    badgeBg: "bg-[#F9E7E1] border-[#D96B52]/45 text-[#7A2F1D]",
  },
] as const;

const STAGE_NAMES: readonly string[] = ["Seed", "Sprout", "Bud", "Blooming"];

interface PlotState {
  seed: SeedType | null;
  stage: GrowthStage;
  popAnim: number;
  waterAnim: number;
}

interface GardenParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  kind: "drop" | "spark" | "leaf";
  text?: string;
}

interface GardenStats {
  gardenPoints: number;
  harvested: number;
}

function getSeedDef(type: SeedType): SeedDef {
  return SEEDS.find((s) => s.type === type) ?? SEEDS[0]!;
}

function readGardenStats(): GardenStats {
  try {
    const raw = localStorage.getItem(GARDEN_STATS_KEY);
    if (!raw) return { gardenPoints: 0, harvested: 0 };
    const parsed = JSON.parse(raw) as Partial<GardenStats>;
    return {
      gardenPoints:
        typeof parsed.gardenPoints === "number" && Number.isFinite(parsed.gardenPoints)
          ? Math.max(0, Math.floor(parsed.gardenPoints))
          : 0,
      harvested:
        typeof parsed.harvested === "number" && Number.isFinite(parsed.harvested)
          ? Math.max(0, Math.floor(parsed.harvested))
          : 0,
    };
  } catch {
    return { gardenPoints: 0, harvested: 0 };
  }
}

function saveGardenStats(stats: GardenStats): void {
  try {
    localStorage.setItem(GARDEN_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function playGardenSound(
  audioRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  freqs: number[],
  duration = 0.07,
  type: OscillatorType = "sine",
  gainLevel = 0.038,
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
      osc.frequency.setValueAtTime(freq, now + idx * (duration * 0.7));
      gain.gain.setValueAtTime(gainLevel, now + idx * (duration * 0.7));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * (duration * 0.7) + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * (duration * 0.7));
      osc.stop(now + idx * (duration * 0.7) + duration + 0.01);
    });
  } catch {
    // Optional audio
  }
}

function getPlotRect(index: number, width: number) {
  const cols = 3;
  const rows = 2;
  const padX = Math.max(20, width * 0.06);
  const gapX = 16;
  const usableW = width - padX * 2 - gapX * (cols - 1);
  const plotW = usableW / cols;
  const plotH = 92;
  const topOffset = 38;
  const gapY = 22;

  const col = index % cols;
  const row = Math.floor(index / cols) % rows;
  const x = padX + col * (plotW + gapX);
  const y = topOffset + row * (plotH + gapY);
  return { x, y, w: plotW, h: plotH, cx: x + plotW / 2, cy: y + plotH - 18 };
}

interface GardenCritter {
  kind: "ladybug" | "beetle";
  x: number;
  y: number;
  dir: 1 | -1;
  stepPhase: number;
  pauseTimer: number;
  targetPlotIndex: number;
}

function createInitialCritters(): GardenCritter[] {
  return [
    { kind: "ladybug", x: 110, y: CANVAS_HEIGHT - 31, dir: 1, stepPhase: 0, pauseTimer: 0, targetPlotIndex: -1 },
    { kind: "beetle", x: 420, y: CANVAS_HEIGHT - 31, dir: -1, stepPhase: 2, pauseTimer: 0, targetPlotIndex: -1 },
  ];
}

function createEmptyPlots(): PlotState[] {
  return Array.from({ length: 6 }, () => ({
    seed: null,
    stage: 0 as GrowthStage,
    popAnim: 0,
    waterAnim: 0,
  }));
}

export function SproutGardenGame() {
  const [selectedSeed, setSelectedSeed] = useState<SeedType>("sprout");
  const [stats, setStats] = useState<GardenStats>(() => readGardenStats());
  const [muted, setMuted] = useState(false);
  const [statusNote, setStatusNote] = useState("Pick a seed and tap any warm soil plot to plant.");
  const [hasWaterable, setHasWaterable] = useState(false);
  const [hasPlanted, setHasPlanted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  const selectedSeedRef = useRef(selectedSeed);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    selectedSeedRef.current = selectedSeed;
  }, [selectedSeed]);

  const gardenRef = useRef({
    width: 680,
    time: 0,
    hoveredPlot: -1,
    plots: createEmptyPlots(),
    particles: [] as GardenParticle[],
    critters: createInitialCritters(),
  });

  const syncPlotFlags = useCallback(() => {
    const plots = gardenRef.current.plots;
    setHasPlanted(plots.some((p) => p.seed !== null));
    setHasWaterable(plots.some((p) => p.seed !== null && p.stage < 3));
  }, []);

  const spawnWaterDrops = (cx: number, cy: number) => {
    const g = gardenRef.current;
    for (let i = 0; i < 7; i++) {
      g.particles.push({
        x: cx + (Math.random() - 0.5) * 34,
        y: cy - 36 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 28,
        vy: 65 + Math.random() * 45,
        life: 0.45,
        maxLife: 0.45,
        color: "#4CA3C9",
        kind: "drop",
      });
    }
  };

  const handleWaterPatch = useCallback(() => {
    const g = gardenRef.current;
    let wateredCount = 0;

    g.plots.forEach((plot, idx) => {
      if (plot.seed !== null && plot.stage < 3) {
        plot.stage = (plot.stage + 1) as GrowthStage;
        plot.popAnim = 1;
        plot.waterAnim = 1;
        const rect = getPlotRect(idx, g.width);
        spawnWaterDrops(rect.cx, rect.cy);
        wateredCount++;
      }
    });

    if (wateredCount > 0) {
      syncPlotFlags();
      setStatusNote(
        wateredCount === 1
          ? "Watered 1 cozy sprout!"
          : `Watered ${wateredCount} plots — watch them grow!`,
      );
      playGardenSound(audioRef, mutedRef.current, [523, 659, 784], 0.06, "sine", 0.035);
    } else {
      setStatusNote("Plant a seed first or harvest blooming plants!");
    }
  }, [syncPlotFlags]);

  const handleClearPatch = useCallback(() => {
    const g = gardenRef.current;
    g.plots = createEmptyPlots();
    g.particles = [];
    syncPlotFlags();
    setStatusNote("Garden bed cleared — ready for fresh seeds.");
    playGardenSound(audioRef, mutedRef.current, [330, 294], 0.055, "sine", 0.025);
  }, [syncPlotFlags]);

  const interactPlot = useCallback(
    (index: number) => {
      const g = gardenRef.current;
      const plot = g.plots[index];
      if (!plot) return;

      const rect = getPlotRect(index, g.width);

      // Empty plot -> plant selected seed
      if (plot.seed === null) {
        const chosen = selectedSeedRef.current;
        plot.seed = chosen;
        plot.stage = 0;
        plot.popAnim = 1;
        for (let i = 0; i < 6; i++) {
          g.particles.push({
            x: rect.cx + (Math.random() - 0.5) * 24,
            y: rect.cy,
            vx: (Math.random() - 0.5) * 55,
            vy: -30 - Math.random() * 40,
            life: 0.4,
            maxLife: 0.4,
            color: i % 2 === 0 ? "#8B5E3C" : "#6E9E75",
            kind: "spark",
          });
        }
        syncPlotFlags();
        setStatusNote(`Planted ${getSeedDef(chosen).label}! Tap again or click Water Patch to grow.`);
        playGardenSound(audioRef, mutedRef.current, [440, 554], 0.055, "triangle", 0.035);
        return;
      }

      // Thirsty plot -> water single plot to advance stage
      if (plot.stage < 3) {
        plot.stage = (plot.stage + 1) as GrowthStage;
        plot.popAnim = 1;
        plot.waterAnim = 1;
        spawnWaterDrops(rect.cx, rect.cy);
        syncPlotFlags();
        const def = getSeedDef(plot.seed);
        setStatusNote(
          plot.stage === 3
            ? `${def.icon} ${def.label} is Blooming! Tap it to harvest +20 points.`
            : `${def.label} grew to ${STAGE_NAMES[plot.stage]}!`,
        );
        playGardenSound(
          audioRef,
          mutedRef.current,
          plot.stage === 3 ? [587, 784, 988] : [523, 659],
          0.06,
          "sine",
          0.035,
        );
        return;
      }

      // Blooming plot -> Harvest for +20 Garden Points!
      const def = getSeedDef(plot.seed);
      plot.seed = null;
      plot.stage = 0;
      plot.popAnim = 0.8;

      setStats((prev) => {
        const next: GardenStats = {
          gardenPoints: prev.gardenPoints + 20,
          harvested: prev.harvested + 1,
        };
        saveGardenStats(next);
        return next;
      });

      g.particles.push({
        x: rect.cx,
        y: rect.cy - 28,
        vx: 0,
        vy: -38,
        life: 0.95,
        maxLife: 0.95,
        color: "#113C2B",
        kind: "leaf",
        text: "+20 🌿",
      });
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const spd = 42 + Math.random() * 62;
        g.particles.push({
          x: rect.cx,
          y: rect.cy - 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 25,
          life: 0.5,
          maxLife: 0.5,
          color: i % 2 === 0 ? def.petalColor : "#6E9E75",
          kind: "spark",
        });
      }

      syncPlotFlags();
      setStatusNote(`Harvested ${def.icon} ${def.label} for +20 Garden Points!`);
      playGardenSound(audioRef, mutedRef.current, [587, 740, 880, 1174], 0.065, "triangle", 0.042);
    },
    [syncPlotFlags],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updateSize = () => {
      gardenRef.current.width = Math.max(300, Math.floor(container.clientWidth));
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

      const g = gardenRef.current;
      g.time += dt;

      // Update plot bounce & water animations
      for (const p of g.plots) {
        if (p.popAnim > 0) p.popAnim = Math.max(0, p.popAnim - dt * 3.6);
        if (p.waterAnim > 0) p.waterAnim = Math.max(0, p.waterAnim - dt * 2.5);
      }

      // Animated ladybug & leaf-beetle crawling along the walnut soil frames & visiting blooms
      const pathCritterY = CANVAS_HEIGHT - 31;
      const bloomingIndices = g.plots
        .map((p, idx) => (p.seed !== null && p.stage === 3 ? idx : -1))
        .filter((idx) => idx >= 0);

      g.critters.forEach((cr, cIdx) => {
        cr.stepPhase += dt * (cr.pauseTimer > 0 ? 3 : 10);

        if (cr.pauseTimer > 0) {
          cr.pauseTimer = Math.max(0, cr.pauseTimer - dt);
          if (cr.pauseTimer === 0) cr.targetPlotIndex = -1;
          return;
        }

        // Assign a blooming plot if available and not currently targeted
        if (cr.targetPlotIndex === -1 && bloomingIndices.length > 0) {
          const picked = bloomingIndices[(cIdx + Math.floor(g.time * 0.5)) % bloomingIndices.length]!;
          cr.targetPlotIndex = picked;
        } else if (cr.targetPlotIndex >= 0 && !bloomingIndices.includes(cr.targetPlotIndex)) {
          cr.targetPlotIndex = -1;
        }

        if (cr.targetPlotIndex >= 0) {
          const rect = getPlotRect(cr.targetPlotIndex, g.width);
          const goalX = rect.cx + (cIdx === 0 ? -18 : 18);
          const goalY = rect.cy + 2;
          const dx = goalX - cr.x;
          const dy = goalY - cr.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 3) {
            cr.pauseTimer = 2.2;
          } else {
            const speed = cr.kind === "ladybug" ? 42 : 34;
            cr.dir = dx >= 0 ? 1 : -1;
            cr.x += (dx / dist) * speed * dt;
            cr.y += (dy / dist) * speed * dt;
          }
        } else {
          // Stroll gently back to & along the bottom walnut soil border
          const dy = pathCritterY - cr.y;
          if (Math.abs(dy) > 1.5) {
            cr.y += Math.sign(dy) * 32 * dt;
          } else {
            cr.y = pathCritterY;
          }
          const speed = cr.kind === "ladybug" ? 34 : 26;
          cr.x += cr.dir * speed * dt;
          if (cr.x > g.width - 36) {
            cr.x = g.width - 36;
            cr.dir = -1;
          } else if (cr.x < 36) {
            cr.x = 36;
            cr.dir = 1;
          }
        }
      });

      // Particles
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const pt = g.particles[i]!;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === "spark") {
          pt.vy += 150 * dt;
        }
        pt.life -= dt;
        if (pt.life <= 0) g.particles.splice(i, 1);
      }

      drawGardenCanvas(canvasRef.current, g);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const hitTestPlot = (clientX: number, clientY: number, canvas: HTMLCanvasElement): number => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const w = gardenRef.current.width;

    for (let i = 0; i < 6; i++) {
      const p = getPlotRect(i, w);
      if (x >= p.x - 4 && x <= p.x + p.w + 4 && y >= p.y - 16 && y <= p.y + p.h + 6) {
        return i;
      }
    }
    return -1;
  };

  return (
    <section className="rounded-3xl border border-border bg-paper p-5 shadow-soft md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-2xl bg-[#8B5E3C] text-base text-[#FBF9F4] shadow-sm">
            🌿
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">Sprout Garden</h2>
              <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-[11px] font-semibold text-forest">
                Cozy Patch
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Plant seeds, water thirsty sprouts, and harvest blooming plants for +20 Garden Points.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3 py-1 text-xs font-bold text-paper tabular-nums">
            <Sprout className="size-3.5" />
            {stats.gardenPoints} pts
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-3 py-1 text-xs font-semibold text-foreground tabular-nums">
            <Trophy className="size-3.5 text-[#B8862D]" />
            Harvested {stats.harvested}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute garden sounds" : "Mute garden sounds"}
            title={muted ? "Unmute sounds" : "Mute sounds"}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* Seed Picker & Patch Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose seed type">
          {SEEDS.map((s) => {
            const active = selectedSeed === s.type;
            return (
              <button
                key={s.type}
                type="button"
                onClick={() => setSelectedSeed(s.type)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-150 hover:scale-[1.03] active:scale-[0.96]",
                  active
                    ? cn(s.badgeBg, "ring-2 ring-forest/25 shadow-sm")
                    : "border-border bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                <span aria-hidden="true">{s.icon}</span>
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleWaterPatch}
            disabled={!hasWaterable}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all duration-150",
              hasWaterable
                ? "bg-emerald text-paper hover:scale-[1.03] active:scale-[0.96]"
                : "cursor-not-allowed border border-border bg-secondary/60 text-muted-foreground opacity-65",
            )}
          >
            <Droplets className="size-3.5" />
            Water Patch 💧
          </button>
          <button
            type="button"
            onClick={handleClearPatch}
            disabled={!hasPlanted}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs font-semibold text-foreground transition-all duration-150",
              hasPlanted ? "hover:bg-secondary active:scale-[0.96]" : "cursor-not-allowed opacity-55",
            )}
          >
            <Eraser className="size-3.5" />
            Clear Patch
          </button>
        </div>
      </div>

      {/* Interactive Garden Canvas */}
      <div className="mt-3">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-2xl border border-[#8B5E3C]/25 bg-[#FBF9F4] select-none"
        >
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => {
              gardenRef.current.hoveredPlot = hitTestPlot(e.clientX, e.clientY, e.currentTarget);
            }}
            onPointerLeave={() => {
              gardenRef.current.hoveredPlot = -1;
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              const idx = hitTestPlot(e.clientX, e.clientY, e.currentTarget);
              if (idx >= 0) {
                interactPlot(idx);
              }
            }}
            className="block h-[276px] w-full cursor-pointer touch-manipulation"
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="font-medium text-[#6F472B]">{statusNote}</p>
          <span className="text-[11px] text-muted-foreground">
            Seed → Sprout → Bud → Blooming (+20 pts)
          </span>
        </div>
      </div>
    </section>
  );
}

function drawGardenCanvas(
  canvas: HTMLCanvasElement | null,
  g: {
    width: number;
    time: number;
    hoveredPlot: number;
    plots: PlotState[];
    particles: GardenParticle[];
    critters: GardenCritter[];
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

  // Warm cream sky & soft garden lawn (#FBF9F4)
  ctx.fillStyle = "#FBF9F4";
  ctx.fillRect(0, 0, w, CANVAS_HEIGHT);

  // Soft sunlit meadow band
  ctx.fillStyle = "#EEF4EA";
  ctx.beginPath();
  ctx.roundRect(10, 14, w - 20, CANVAS_HEIGHT - 36, 18);
  ctx.fill();

  // Warm walnut garden path along bottom
  const pathY = CANVAS_HEIGHT - 24;
  ctx.fillStyle = "#E9DEC9";
  ctx.fillRect(14, pathY - 6, w - 28, 16);
  ctx.strokeStyle = "#8B5E3C";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, pathY - 6);
  ctx.lineTo(w - 14, pathY - 6);
  ctx.stroke();

  // 6 Interactive Soil Plots
  for (let i = 0; i < 6; i++) {
    const plot = g.plots[i]!;
    const rect = getPlotRect(i, w);
    const hovered = g.hoveredPlot === i;
    const scalePop = 1 + Math.sin(plot.popAnim * Math.PI) * 0.14;

    // Subtle plot shadow & wooden frame
    ctx.save();
    ctx.fillStyle = hovered ? "#E5D5BE" : "#EFE5D5";
    ctx.strokeStyle = hovered ? "#113C2B" : "rgba(139, 94, 60, 0.35)";
    ctx.lineWidth = hovered ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y + 42, rect.w, rect.h - 42, 14);
    ctx.fill();
    ctx.stroke();

    // Rich walnut brown soil mound
    ctx.fillStyle = plot.waterAnim > 0.1 ? "#6B4226" : "#8B5E3C";
    ctx.beginPath();
    ctx.ellipse(rect.cx, rect.cy + 4, rect.w * 0.36, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Empty hint "+" mark or cute growing plant
    if (plot.seed === null) {
      ctx.fillStyle = hovered ? "#113C2B" : "rgba(111, 71, 43, 0.45)";
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(hovered ? "+ Plant" : "Empty", rect.cx, rect.cy - 14);
    } else {
      drawGardenPlant(ctx, plot, rect.cx, rect.cy, scalePop, g.time + i * 0.9);
    }
    ctx.restore();
  }

  // Cute strolling ladybug & leaf-beetle along walnut soil frames & blooming plants
  for (const cr of g.critters) {
    drawCritter(ctx, cr);
  }

  // Water droplets, sparks, and "+20 🌿" harvest labels
  for (const pt of g.particles) {
    ctx.save();
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    if (pt.kind === "leaf" && pt.text) {
      ctx.font = "bold 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text, pt.x, pt.y);
    } else if (pt.kind === "drop") {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, 2.3, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGardenPlant(
  ctx: CanvasRenderingContext2D,
  plot: PlotState,
  cx: number,
  cy: number,
  scalePop: number,
  t: number,
) {
  if (!plot.seed) return;
  const def = getSeedDef(plot.seed);
  const sway = Math.sin(t * 2.4) * (plot.stage === 3 ? 2.8 : 1.2);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scalePop, scalePop);

  if (plot.stage === 0) {
    // Stage 0: Cute tucked Seed
    ctx.fillStyle = "#E5D3B3";
    ctx.strokeStyle = "#6F472B";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -6, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny sleeping/happy eyes on seed
    ctx.fillStyle = "#113C2B";
    ctx.fillRect(-3.5, -7, 1.8, 2);
    ctx.fillRect(1.8, -7, 1.8, 2);
  } else if (plot.stage === 1) {
    // Stage 1: Cute Baby Sprout
    ctx.strokeStyle = def.leafColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.5, -12, sway, -24);
    ctx.stroke();

    ctx.fillStyle = "#6BBF7E";
    ctx.beginPath();
    ctx.ellipse(sway - 7, -25, 8, 4.5, -0.45, 0, Math.PI * 2);
    ctx.ellipse(sway + 7, -25, 8, 4.5, 0.45, 0, Math.PI * 2);
    ctx.fill();

    drawTinyFace(ctx, sway, -15, 0.8);
  } else if (plot.stage === 2) {
    // Stage 2: Budding Plant
    ctx.strokeStyle = def.leafColor;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.6, -18, sway, -36);
    ctx.stroke();

    // Side leaves
    ctx.fillStyle = def.leafColor;
    ctx.beginPath();
    ctx.ellipse(-9 + sway * 0.4, -18, 9, 4.5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(9 + sway * 0.4, -15, 9, 4.5, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Colored bud
    ctx.fillStyle = def.petalColor;
    ctx.strokeStyle = "#113C2B";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sway, -40, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawTinyFace(ctx, sway, -40, 0.9);
  } else {
    // Stage 3: Full Blooming Plant with golden ready-halo!
    ctx.fillStyle = "rgba(232, 188, 75, 0.25)";
    ctx.beginPath();
    ctx.arc(sway, -45, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = def.leafColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.5, -22, sway, -42);
    ctx.stroke();

    // Lush twin leaves
    ctx.fillStyle = def.leafColor;
    ctx.beginPath();
    ctx.ellipse(-11 + sway * 0.4, -20, 10, 5, -0.45, 0, Math.PI * 2);
    ctx.ellipse(11 + sway * 0.4, -18, 10, 5, 0.45, 0, Math.PI * 2);
    ctx.fill();

    if (plot.seed === "daisy") {
      ctx.fillStyle = def.petalColor;
      ctx.strokeStyle = "#C9A24D";
      ctx.lineWidth = 1.1;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + t * 0.25;
        ctx.beginPath();
        ctx.ellipse(sway + Math.cos(ang) * 12, -45 + Math.sin(ang) * 12, 6.5, 4, ang, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = def.centerColor;
      ctx.beginPath();
      ctx.arc(sway, -45, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (plot.seed === "clover") {
      ctx.fillStyle = def.petalColor;
      ctx.strokeStyle = "#113C2B";
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(sway + Math.cos(ang) * 8, -45 + Math.sin(ang) * 8, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (plot.seed === "berry") {
      ctx.fillStyle = def.petalColor;
      ctx.strokeStyle = "#7A2F1D";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sway, -44, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Berry crown
      ctx.fillStyle = "#4D9E6B";
      ctx.beginPath();
      ctx.ellipse(sway - 5, -57, 6, 3, -0.35, 0, Math.PI * 2);
      ctx.ellipse(sway + 5, -57, 6, 3, 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Blooming Sprout Tree Crown
      ctx.fillStyle = def.petalColor;
      ctx.strokeStyle = "#113C2B";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sway - 7, -43, 10, 0, Math.PI * 2);
      ctx.arc(sway + 7, -43, 10, 0, Math.PI * 2);
      ctx.arc(sway, -51, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawTinyFace(ctx, sway, -45, 1);

    // Subtle "Harvest!" badge above bloom
    ctx.fillStyle = "#113C2B";
    ctx.font = "bold 9px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("✨ Harvest", sway, -68);
  }

  ctx.restore();
}

function drawTinyFace(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#113C2B";
  ctx.beginPath();
  ctx.arc(-4, -1, 1.4, 0, Math.PI * 2);
  ctx.arc(4, -1, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(232, 145, 135, 0.75)";
  ctx.beginPath();
  ctx.arc(-6.5, 1.5, 1.8, 0, Math.PI * 2);
  ctx.arc(6.5, 1.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#113C2B";
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0.5, 2.8, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawCritter(ctx: CanvasRenderingContext2D, cr: GardenCritter) {
  const bob = Math.abs(Math.sin(cr.stepPhase)) * 1.1;
  ctx.save();
  ctx.translate(cr.x, cr.y - bob);
  ctx.scale(cr.dir, 1);

  // Tiny legs & antennae
  ctx.strokeStyle = "#113C2B";
  ctx.lineWidth = 1.2;
  const legSwing = Math.sin(cr.stepPhase) * 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-5 + legSwing, 5);
  ctx.moveTo(0, 2);
  ctx.lineTo(0 - legSwing, 5);
  ctx.moveTo(4, 2);
  ctx.lineTo(5 + legSwing, 5);
  ctx.moveTo(7.5, -2.5);
  ctx.lineTo(10, -4.5);
  ctx.stroke();

  // Shell
  ctx.fillStyle = cr.kind === "ladybug" ? "#D95D43" : "#5CA371";
  ctx.strokeStyle = "#113C2B";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = "#113C2B";
  ctx.beginPath();
  ctx.arc(6.5, -1.5, 2.8, 0, Math.PI * 2);
  ctx.fill();

  if (cr.kind === "ladybug") {
    ctx.beginPath();
    ctx.arc(-2.5, -3.5, 1.3, 0, Math.PI * 2);
    ctx.arc(1.5, -4.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = "#DFF2E4";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, -2.5);
    ctx.quadraticCurveTo(0, -4.8, 3.5, -3.2);
    ctx.stroke();
  }

  ctx.restore();
}
