import { ChevronDown, ChevronUp, RotateCcw, Trophy, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const HIGH_SCORE_KEY = "resortify_eco_runner_best";
const GAMES_PLAYED_KEY = "resortify_eco_runner_games";
const CANVAS_HEIGHT = 248;
const GROUND_Y = 212;

export interface EcoRunnerStats {
  highScore: number;
  gamesPlayed: number;
}

const BASE_SPEED = 320;
const MAX_SPEED = 690;
const SPEED_ACCEL = 7.5;

const JUMP_VELOCITY = -530;
const GRAVITY = 1580;
const EARLY_RELEASE_GRAVITY = 3100;
const FAST_FALL_GRAVITY = 3600;

const RUNNER_X = 52;
const STAND_W = 34;
const STAND_H = 42;
const DUCK_W = 46;
const DUCK_H = 24;

type GamePhase = "idle" | "running" | "gameover";
type ObstacleKind = "bin" | "ewaste" | "monitor" | "drone" | "smog";
type TokenKind = "leaf" | "recycle";

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  phase: number;
}

interface Collectible {
  kind: TokenKind;
  x: number;
  baseY: number;
  y: number;
  r: number;
  phase: number;
  collected: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingLabel {
  x: number;
  y: number;
  text: string;
  life: number;
}

interface GroundDot {
  x: number;
  yOffset: number;
  w: number;
  tuft: boolean;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  speedScale: number;
}

function formatScore(n: number): string {
  return String(Math.max(0, Math.min(99999, Math.floor(n)))).padStart(5, "0");
}

function readHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function readGamesPlayed(): number {
  try {
    const raw = localStorage.getItem(GAMES_PLAYED_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveGamesPlayed(count: number): void {
  try {
    localStorage.setItem(GAMES_PLAYED_KEY, String(Math.floor(count)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getEcoRunnerStats(): EcoRunnerStats {
  return { highScore: readHighScore(), gamesPlayed: readGamesPlayed() };
}

function playTone(
  audioRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  freqs: number[],
  duration = 0.07,
  type: OscillatorType = "square",
  gainLevel = 0.035,
): void {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
      osc.frequency.setValueAtTime(freq, now + idx * (duration * 0.8));
      gain.gain.setValueAtTime(gainLevel, now + idx * (duration * 0.8));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * (duration * 0.8) + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * (duration * 0.8));
      osc.stop(now + idx * (duration * 0.8) + duration + 0.01);
    });
  } catch {
    // Audio playback is strictly optional
  }
}

function isInteractiveFormFocus(target: EventTarget | null, allowSpaceOnButton: boolean): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
    return true;
  }
  if (!allowSpaceOnButton && tag === "BUTTON") {
    return true;
  }
  return false;
}

export function EcoRunnerGame({
  collapsible = false,
  onStatsChange,
}: {
  collapsible?: boolean | undefined;
  onStatsChange?: ((stats: EcoRunnerStats) => void) | undefined;
}) {
  const [expanded, setExpanded] = useState(true);
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [scoreDisplay, setScoreDisplay] = useState(0);
  const [highScore, setHighScore] = useState<number>(() => readHighScore());
  const [muted, setMuted] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(muted);
  const expandedRef = useRef(expanded);
  const onStatsChangeRef = useRef(onStatsChange);

  useEffect(() => {
    onStatsChangeRef.current = onStatsChange;
  }, [onStatsChange]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const gameRef = useRef({
    width: 680,
    phase: "idle" as GamePhase,
    speed: BASE_SPEED,
    distance: 0,
    bonusScore: 0,
    highScore: readHighScore(),
    lastMilestone: 0,
    milestoneFlashTimer: 0,
    milestoneValue: 0,
    runnerY: GROUND_Y - STAND_H,
    runnerVy: 0,
    isJumping: false,
    jumpHeld: false,
    duckHeld: false,
    runAnim: 0,
    idleAnim: 0,
    spawnTimer: 0.75,
    tokenTimer: 2.2,
    obstacles: [] as Obstacle[],
    collectibles: [] as Collectible[],
    particles: [] as Particle[],
    labels: [] as FloatingLabel[],
    groundDots: [] as GroundDot[],
    clouds: [] as Cloud[],
    initializedScenery: false,
  });

  const initScenery = useCallback((width: number) => {
    const g = gameRef.current;
    g.groundDots = Array.from({ length: 28 }, (_, i) => ({
      x: (i * width) / 24 + Math.random() * 18,
      yOffset: 4 + Math.random() * 18,
      w: 2 + Math.floor(Math.random() * 6),
      tuft: i % 5 === 0,
    }));
    g.clouds = [
      { x: width * 0.22, y: 30, w: 48, speedScale: 0.14 },
      { x: width * 0.56, y: 46, w: 38, speedScale: 0.1 },
      { x: width * 0.84, y: 24, w: 54, speedScale: 0.18 },
    ];
    g.initializedScenery = true;
  }, []);

  const resetAndStart = useCallback(() => {
    const g = gameRef.current;
    g.phase = "running";
    g.speed = BASE_SPEED;
    g.distance = 0;
    g.bonusScore = 0;
    g.lastMilestone = 0;
    g.milestoneFlashTimer = 0;
    g.milestoneValue = 0;
    g.runnerY = GROUND_Y - STAND_H;
    g.runnerVy = 0;
    g.isJumping = false;
    g.duckHeld = false;
    g.runAnim = 0;
    g.spawnTimer = 0.7;
    g.tokenTimer = 1.9;
    g.obstacles = [];
    g.collectibles = [];
    g.particles = [];
    g.labels = [];
    setScoreDisplay(0);
    setPhase("running");
    playTone(audioRef, mutedRef.current, [440, 587], 0.055, "square", 0.03);
  }, []);

  const triggerJump = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === "idle" || g.phase === "gameover") {
      resetAndStart();
      g.runnerVy = JUMP_VELOCITY;
      g.isJumping = true;
      g.jumpHeld = true;
      return;
    }
    if (!g.isJumping) {
      g.runnerVy = JUMP_VELOCITY;
      g.isJumping = true;
      g.jumpHeld = true;
      g.duckHeld = false;
      for (let i = 0; i < 5; i++) {
        g.particles.push({
          x: RUNNER_X + 10 + Math.random() * 14,
          y: GROUND_Y - 2,
          vx: -45 - Math.random() * 55,
          vy: -25 - Math.random() * 45,
          life: 0.28,
          maxLife: 0.28,
          color: "#8B5E3C",
          size: 2.5,
        });
      }
      playTone(audioRef, mutedRef.current, [520], 0.06, "square", 0.028);
    }
  }, [resetAndStart]);

  const releaseJump = useCallback(() => {
    gameRef.current.jumpHeld = false;
  }, []);

  const setDuck = useCallback((down: boolean) => {
    const g = gameRef.current;
    g.duckHeld = down;
    if (down && !g.isJumping && g.phase === "running") {
      g.runnerY = GROUND_Y - DUCK_H;
    } else if (!down && !g.isJumping && g.phase === "running") {
      g.runnerY = GROUND_Y - STAND_H;
    }
  }, []);

  // Keyboard controls — strictly ignore inputs/textareas/selects/contentEditable
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!expandedRef.current) return;
      const isJumpKey = e.code === "Space" || e.code === "ArrowUp";
      const isDuckKey = e.code === "ArrowDown";
      if (!isJumpKey && !isDuckKey) return;

      if (isInteractiveFormFocus(e.target, e.code !== "Space")) return;
      if (isInteractiveFormFocus(document.activeElement, e.code !== "Space")) return;
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest("[data-arcade-game='bindrop']")) {
        return;
      }

      e.preventDefault();
      if (isJumpKey && !e.repeat) {
        triggerJump();
      } else if (isDuckKey) {
        setDuck(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        releaseJump();
      } else if (e.code === "ArrowDown") {
        setDuck(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [releaseJump, setDuck, triggerJump]);

  // ResizeObserver for crisp Retina DPR scaling
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const w = Math.max(300, Math.floor(container.clientWidth));
      gameRef.current.width = w;
      if (!gameRef.current.initializedScenery) {
        initScenery(w);
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [expanded, initScenery]);

  // Main 60fps requestAnimationFrame loop
  useEffect(() => {
    if (!expanded) return;

    let rafId = 0;
    let lastTime = performance.now();

    const spawnObstacle = (w: number, currentScore: number) => {
      const g = gameRef.current;
      const flyingUnlocked = currentScore >= 150;
      const pickFlying = flyingUnlocked && Math.random() < 0.34;

      if (pickFlying) {
        const kind: ObstacleKind = Math.random() < 0.5 ? "drone" : "smog";
        const obsW = kind === "drone" ? 38 : 42;
        const obsH = kind === "drone" ? 22 : 24;
        g.obstacles.push({
          kind,
          x: w + 24,
          y: GROUND_Y - 50,
          w: obsW,
          h: obsH,
          phase: Math.random() * Math.PI * 2,
        });
        return;
      }

      const roll = Math.random();
      const kind: ObstacleKind = roll < 0.35 ? "bin" : roll < 0.7 ? "ewaste" : "monitor";
      const dims =
        kind === "bin"
          ? { w: 26, h: 36 }
          : kind === "ewaste"
            ? { w: 36, h: 32 }
            : { w: 32, h: 38 };

      g.obstacles.push({
        kind,
        x: w + 24,
        y: GROUND_Y - dims.h,
        w: dims.w,
        h: dims.h,
        phase: 0,
      });
    };

    const spawnToken = (w: number) => {
      const g = gameRef.current;
      const tooClose = g.obstacles.some((o) => Math.abs(o.x - (w + 40)) < 90);
      const baseY = tooClose ? GROUND_Y - 76 : Math.random() < 0.65 ? GROUND_Y - 70 : GROUND_Y - 26;
      g.collectibles.push({
        kind: Math.random() < 0.55 ? "leaf" : "recycle",
        x: w + 40,
        baseY,
        y: baseY,
        r: 10,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    };

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const g = gameRef.current;
      const w = g.width;

      if (!g.initializedScenery) {
        initScenery(w);
      }

      if (g.phase === "idle") {
        g.idleAnim += dt * 4.5;
        for (const c of g.clouds) {
          c.x -= 16 * c.speedScale * dt;
          if (c.x + c.w < -10) c.x = w + 20;
        }
      } else if (g.phase === "running") {
        g.speed = Math.min(MAX_SPEED, g.speed + SPEED_ACCEL * dt);
        g.distance += g.speed * dt;
        g.runAnim += dt * (g.speed / 28);

        const totalScore = Math.floor(g.distance * 0.045) + g.bonusScore;
        setScoreDisplay(totalScore);

        const milestoneBucket = Math.floor(totalScore / 100);
        if (milestoneBucket > g.lastMilestone && totalScore >= 100) {
          g.lastMilestone = milestoneBucket;
          g.milestoneValue = milestoneBucket * 100;
          g.milestoneFlashTimer = 1.2;
          playTone(audioRef, mutedRef.current, [659, 880], 0.09, "square", 0.032);
        }

        if (g.milestoneFlashTimer > 0) {
          g.milestoneFlashTimer = Math.max(0, g.milestoneFlashTimer - dt);
        }

        // Runner vertical physics
        const targetDuck = g.duckHeld && !g.isJumping;
        const activeH = targetDuck ? DUCK_H : STAND_H;
        const activeW = targetDuck ? DUCK_W : STAND_W;

        if (g.isJumping) {
          let gravity = GRAVITY;
          if (g.duckHeld) {
            gravity = FAST_FALL_GRAVITY;
          } else if (!g.jumpHeld && g.runnerVy < -120) {
            gravity = EARLY_RELEASE_GRAVITY;
          }
          g.runnerVy += gravity * dt;
          g.runnerY += g.runnerVy * dt;

          const landingY = GROUND_Y - (g.duckHeld ? DUCK_H : STAND_H);
          if (g.runnerY >= landingY) {
            g.runnerY = landingY;
            g.runnerVy = 0;
            g.isJumping = false;
          }
        } else {
          g.runnerY = GROUND_Y - activeH;
        }

        // Clouds & Ground scroll
        for (const c of g.clouds) {
          c.x -= g.speed * c.speedScale * dt;
          if (c.x + c.w < -16) {
            c.x = w + 24 + Math.random() * 40;
            c.y = 20 + Math.random() * 38;
          }
        }
        for (const dot of g.groundDots) {
          dot.x -= g.speed * dt;
          if (dot.x < -14) {
            dot.x = w + Math.random() * 24;
          }
        }

        // Spawn obstacles & collectibles
        g.spawnTimer -= dt;
        if (g.spawnTimer <= 0) {
          spawnObstacle(w, totalScore);
          const minGapSec = Math.max(0.68, 1.32 - (g.speed - BASE_SPEED) / 620);
          g.spawnTimer = minGapSec + Math.random() * 0.65;
        }

        g.tokenTimer -= dt;
        if (g.tokenTimer <= 0) {
          spawnToken(w);
          g.tokenTimer = 2.6 + Math.random() * 2.4;
        }

        // Runner forgiving hitbox
        const rx = RUNNER_X + 6;
        const ry = g.runnerY + 5;
        const rw = activeW - 12;
        const rh = activeH - 8;

        // Move obstacles & check collisions
        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const obs = g.obstacles[i]!;
          obs.x -= g.speed * dt;
          obs.phase += dt * 7;

          const ox = obs.x + 4;
          const oy = obs.y + 4;
          const ow = obs.w - 8;
          const oh = obs.h - 7;

          if (rx < ox + ow && rx + rw > ox && ry < oy + oh && ry + rh > oy) {
            g.phase = "gameover";
            setPhase("gameover");
            const nextGames = readGamesPlayed() + 1;
            saveGamesPlayed(nextGames);
            if (totalScore > g.highScore) {
              g.highScore = totalScore;
              saveHighScore(totalScore);
              setHighScore(totalScore);
            }
            onStatsChangeRef.current?.({ highScore: g.highScore, gamesPlayed: nextGames });
            playTone(audioRef, mutedRef.current, [220, 145], 0.11, "sawtooth", 0.04);
            break;
          }

          if (obs.x + obs.w < -30) {
            g.obstacles.splice(i, 1);
          }
        }

        // Move collectibles & check pickups
        for (let i = g.collectibles.length - 1; i >= 0; i--) {
          const item = g.collectibles[i]!;
          item.x -= g.speed * dt;
          item.phase += dt * 5;
          item.y = item.baseY + Math.sin(item.phase) * 5;

          const cx = item.x;
          const cy = item.y;
          const nearestX = Math.max(rx, Math.min(cx, rx + rw));
          const nearestY = Math.max(ry, Math.min(cy, ry + rh));
          const dx = cx - nearestX;
          const dy = cy - nearestY;

          if (!item.collected && dx * dx + dy * dy <= (item.r + 3) * (item.r + 3)) {
            item.collected = true;
            g.bonusScore += 25;
            const nextTotal = Math.floor(g.distance * 0.045) + g.bonusScore;
            setScoreDisplay(nextTotal);
            g.labels.push({ x: cx, y: cy - 8, text: "+25", life: 0.75 });
            for (let p = 0; p < 10; p++) {
              const angle = (p / 10) * Math.PI * 2;
              const spd = 45 + Math.random() * 65;
              g.particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd - 25,
                life: 0.45,
                maxLife: 0.45,
                color: p % 2 === 0 ? "#2E7D5B" : "#C9A24D",
                size: 3,
              });
            }
            playTone(audioRef, mutedRef.current, [587, 784, 988], 0.055, "triangle", 0.045);
            g.collectibles.splice(i, 1);
            continue;
          }

          if (item.x < -30) {
            g.collectibles.splice(i, 1);
          }
        }
      }

      // Particles & labels continue updating briefly on gameover too
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
        if (p.life <= 0) g.particles.splice(i, 1);
      }
      for (let i = g.labels.length - 1; i >= 0; i--) {
        const lbl = g.labels[i]!;
        lbl.y -= 32 * dt;
        lbl.life -= dt;
        if (lbl.life <= 0) g.labels.splice(i, 1);
      }

      drawFrame(canvasRef.current, g);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [expanded, initScenery]);

  return (
    <section className="rounded-3xl border border-border bg-paper p-5 shadow-soft md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-2xl bg-forest text-base text-paper shadow-sm">
            🌱
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">Eco-Runner</h2>
              <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-[11px] font-semibold text-forest">
                Mini-Game
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Jump over waste, duck smog drones, and grab floating green tokens.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-3 py-1 text-xs font-semibold text-foreground tabular-nums">
            <Trophy className="size-3.5 text-[#B8862D]" />
            HI {formatScore(Math.max(highScore, scoreDisplay))}
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute arcade sounds" : "Mute arcade sounds"}
            title={muted ? "Unmute sounds" : "Mute sounds"}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-secondary/60 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
          </button>
          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs font-semibold text-foreground transition hover:bg-secondary"
            >
              {expanded ? (
                <>
                  Hide <ChevronUp className="size-3.5" />
                </>
              ) : (
                <>
                  Play <ChevronDown className="size-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-4">
          <div
            ref={containerRef}
            className="relative overflow-hidden rounded-2xl border border-[#8B5E3C]/25 bg-[#FBF9F4] select-none"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.preventDefault();
                triggerJump();
              }}
              onPointerUp={() => releaseJump()}
              onPointerCancel={() => releaseJump()}
              className="block h-[248px] w-full cursor-pointer touch-manipulation"
            />

            {phase === "idle" && (
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerJump();
                }}
                className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-[#FBF9F4]/55 px-4 text-center backdrop-blur-[1px]"
              >
                <span className="rounded-full border border-forest/20 bg-paper/95 px-4 py-1.5 text-xs font-semibold tracking-wide text-forest shadow-sm">
                  Press Space or Tap to Run
                </span>
                <span className="mt-2 text-[11px] text-[#6F472B]">
                  ↑ / Space to Jump · Hold ↓ to Duck · Collect 🌿 for +25
                </span>
              </div>
            )}

            {phase === "gameover" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FBF9F4]/78 px-4 text-center backdrop-blur-[1.5px]">
                <p className="font-mono text-xs font-bold tracking-[0.22em] text-[#6F472B] uppercase">
                  Game Over
                </p>
                <p className="mt-1 text-sm font-semibold text-forest tabular-nums">
                  Score {formatScore(scoreDisplay)}
                </p>
                <button
                  type="button"
                  onClick={resetAndStart}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-1.5 text-xs font-semibold text-paper shadow-sm transition-all duration-200 hover:scale-[1.03] active:scale-[0.96]"
                >
                  <RotateCcw className="size-3.5" /> Play again
                </button>
              </div>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                  Space
                </kbd>{" "}
                /{" "}
                <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                  ↑
                </kbd>{" "}
                Jump (hold for higher)
              </span>
              <span>
                <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                  ↓
                </kbd>{" "}
                Duck (after 150 pts: drones!)
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerJump();
                }}
                onPointerUp={() => releaseJump()}
                className="rounded-lg border border-border bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground active:scale-95"
              >
                Jump
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDuck(true);
                }}
                onPointerUp={() => setDuck(false)}
                onPointerLeave={() => setDuck(false)}
                onPointerCancel={() => setDuck(false)}
                className="rounded-lg border border-border bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground active:scale-95"
              >
                Duck
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function drawFrame(
  canvas: HTMLCanvasElement | null,
  g: {
    width: number;
    phase: GamePhase;
    distance: number;
    bonusScore: number;
    highScore: number;
    milestoneFlashTimer: number;
    milestoneValue: number;
    runnerY: number;
    isJumping: boolean;
    duckHeld: boolean;
    runAnim: number;
    idleAnim: number;
    obstacles: Obstacle[];
    collectibles: Collectible[];
    particles: Particle[];
    labels: FloatingLabel[];
    groundDots: GroundDot[];
    clouds: Cloud[];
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

  // Warm cream sky (#FBF9F4)
  ctx.fillStyle = "#FBF9F4";
  ctx.fillRect(0, 0, w, CANVAS_HEIGHT);

  // Soft clouds
  ctx.fillStyle = "#EDE8DB";
  for (const c of g.clouds) {
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, c.w, 10, 5);
    ctx.arc(c.x + c.w * 0.35, c.y, 8, 0, Math.PI * 2);
    ctx.arc(c.x + c.w * 0.65, c.y - 2, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Earthy brown ground line & pebbles (#8B5E3C)
  ctx.strokeStyle = "#8B5E3C";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(w, GROUND_Y);
  ctx.stroke();

  for (const dot of g.groundDots) {
    if (dot.tuft) {
      ctx.strokeStyle = "#6E9E75";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dot.x, GROUND_Y);
      ctx.lineTo(dot.x - 2, GROUND_Y - 5);
      ctx.moveTo(dot.x + 2, GROUND_Y);
      ctx.lineTo(dot.x + 4, GROUND_Y - 4);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#8B5E3C";
      ctx.globalAlpha = 0.42;
      ctx.fillRect(dot.x, GROUND_Y + dot.yOffset, dot.w, 2);
      ctx.globalAlpha = 1;
    }
  }

  // Bonus collectibles (Leaves / Recycling Tokens)
  for (const item of g.collectibles) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.fillStyle = "rgba(46, 125, 91, 0.16)";
    ctx.beginPath();
    ctx.arc(0, 0, item.r + 4, 0, Math.PI * 2);
    ctx.fill();

    if (item.kind === "leaf") {
      ctx.fillStyle = "#2E7D5B";
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FBF9F4";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-5, 3);
      ctx.lineTo(5, -3);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#113C2B";
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#9BE0BA";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0.4, Math.PI * 1.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Obstacles
  for (const obs of g.obstacles) {
    drawObstacle(ctx, obs);
  }

  // Runner (Sprout-Bot in #113C2B)
  drawRunner(ctx, g);

  // Sparkle particles & floating "+25" labels
  for (const p of g.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
  for (const lbl of g.labels) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, lbl.life * 1.5));
    ctx.font = "bold 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#113C2B";
    ctx.fillText(lbl.text, lbl.x - 12, lbl.y);
    ctx.restore();
  }

  // Retro Chrome T-Rex score counter in top-right corner
  const liveScore = Math.floor(g.distance * 0.045) + g.bonusScore;
  const best = Math.max(g.highScore, liveScore);
  const flashing = g.milestoneFlashTimer > 0;
  const flashVisible = !flashing || Math.floor(g.milestoneFlashTimer * 8) % 2 === 0;
  const shownScore = flashing ? g.milestoneValue : liveScore;

  ctx.font = "bold 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "right";
  ctx.fillStyle = "#8B5E3C";
  ctx.fillText(`HI ${formatScore(best)}`, w - 74, 24);
  if (flashVisible) {
    ctx.fillStyle = flashing ? "#2E7D5B" : "#113C2B";
    ctx.fillText(formatScore(shownScore), w - 16, 24);
  }
  ctx.textAlign = "left";
}

function drawRunner(
  ctx: CanvasRenderingContext2D,
  g: {
    phase: GamePhase;
    runnerY: number;
    isJumping: boolean;
    duckHeld: boolean;
    runAnim: number;
    idleAnim: number;
  },
) {
  const ducking = g.duckHeld && !g.isJumping && g.phase === "running";
  const bob = g.phase === "idle" ? Math.sin(g.idleAnim) * 1.5 : 0;
  const y = g.runnerY + bob;

  // Ground shadow
  const airRatio = Math.max(0.35, 1 - (GROUND_Y - STAND_H - g.runnerY) / 140);
  ctx.fillStyle = "rgba(17, 60, 43, 0.14)";
  ctx.beginPath();
  ctx.ellipse(RUNNER_X + (ducking ? 23 : 17), GROUND_Y + 2, (ducking ? 18 : 13) * airRatio, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  if (ducking) {
    // Sprout-Bot crouched / streamlined dash
    ctx.fillStyle = "#113C2B";
    ctx.beginPath();
    ctx.roundRect(RUNNER_X, y + 2, DUCK_W - 6, DUCK_H - 8, 7);
    ctx.fill();

    // Visor
    ctx.fillStyle = "#FBF9F4";
    ctx.beginPath();
    ctx.roundRect(RUNNER_X + DUCK_W - 21, y + 5, 12, 7, 3);
    ctx.fill();
    ctx.fillStyle = "#113C2B";
    ctx.fillRect(RUNNER_X + DUCK_W - 13, y + 7, 2.5, 3);

    // Trailing leaf sprout
    ctx.fillStyle = "#6E9E75";
    ctx.beginPath();
    ctx.ellipse(RUNNER_X - 2, y + 5, 7, 3.5, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Fast alternating legs
    const stepA = Math.sin(g.runAnim) > 0;
    ctx.fillStyle = "#113C2B";
    ctx.fillRect(RUNNER_X + 9, y + DUCK_H - 7, 6, stepA ? 7 : 4);
    ctx.fillRect(RUNNER_X + 24, y + DUCK_H - 7, 6, stepA ? 4 : 7);
  } else {
    // Leaf stem & twin sprout on top
    const sway = g.phase === "running" ? Math.sin(g.runAnim * 0.7) * 2 : 0;
    ctx.strokeStyle = "#113C2B";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(RUNNER_X + 17, y + 6);
    ctx.lineTo(RUNNER_X + 17 + sway * 0.5, y - 1);
    ctx.stroke();

    ctx.fillStyle = "#5B9A68";
    ctx.beginPath();
    ctx.ellipse(RUNNER_X + 12 + sway * 0.4, y - 1, 6, 3.2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(RUNNER_X + 22 + sway * 0.4, y - 1, 6, 3.2, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Rounded forest-green body & hood
    ctx.fillStyle = "#113C2B";
    ctx.beginPath();
    ctx.roundRect(RUNNER_X + 2, y + 5, STAND_W - 4, STAND_H - 14, 9);
    ctx.fill();

    // Cozy cream visor face
    ctx.fillStyle = "#FBF9F4";
    ctx.beginPath();
    ctx.roundRect(RUNNER_X + 13, y + 10, 17, 10, 4);
    ctx.fill();

    // Eyes (X-eyes on gameover, alert eyes when running/jumping)
    ctx.fillStyle = "#113C2B";
    if (g.phase === "gameover") {
      ctx.font = "bold 9px monospace";
      ctx.fillText("x x", RUNNER_X + 14, y + 18);
    } else {
      ctx.fillRect(RUNNER_X + 17, y + 13, 2.5, 4);
      ctx.fillRect(RUNNER_X + 24, y + 13, 2.5, 4);
    }

    // Little scarf / leaf accent
    ctx.fillStyle = "#8B5E3C";
    ctx.fillRect(RUNNER_X + 7, y + 23, 20, 3);

    // Legs (jump tucked vs crisp 2-beat run cycle)
    ctx.fillStyle = "#113C2B";
    if (g.isJumping) {
      ctx.fillRect(RUNNER_X + 7, y + STAND_H - 10, 6, 7);
      ctx.fillRect(RUNNER_X + 21, y + STAND_H - 12, 6, 7);
    } else if (g.phase === "idle") {
      ctx.fillRect(RUNNER_X + 8, y + STAND_H - 10, 6, 10);
      ctx.fillRect(RUNNER_X + 20, y + STAND_H - 10, 6, 10);
    } else {
      const stride = Math.sin(g.runAnim) > 0;
      ctx.fillRect(RUNNER_X + 8, y + STAND_H - 10, 6, stride ? 10 : 6);
      ctx.fillRect(RUNNER_X + 20, y + STAND_H - 10, 6, stride ? 6 : 10);
    }
  }
  ctx.restore();
}

function drawObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle) {
  ctx.save();
  if (obs.kind === "bin") {
    // Trash Bin
    ctx.fillStyle = "#6F472B";
    ctx.beginPath();
    ctx.roundRect(obs.x + 2, obs.y + 6, obs.w - 4, obs.h - 6, 3);
    ctx.fill();
    // Lid
    ctx.fillStyle = "#4E321E";
    ctx.fillRect(obs.x, obs.y + 2, obs.w, 5);
    ctx.fillRect(obs.x + 9, obs.y, obs.w - 18, 3);
    // Ribs
    ctx.fillStyle = "#8B5E3C";
    ctx.fillRect(obs.x + 7, obs.y + 11, 2.5, obs.h - 15);
    ctx.fillRect(obs.x + 12, obs.y + 11, 2.5, obs.h - 15);
    ctx.fillRect(obs.x + 17, obs.y + 11, 2.5, obs.h - 15);
  } else if (obs.kind === "ewaste") {
    // E-Waste Stack (two boxes + amber warning mark)
    ctx.fillStyle = "#3D4A43";
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y + 14, obs.w, 18, 3);
    ctx.fill();
    ctx.fillStyle = "#52635A";
    ctx.beginPath();
    ctx.roundRect(obs.x + 4, obs.y, obs.w - 8, 15, 3);
    ctx.fill();
    ctx.fillStyle = "#D29B38";
    ctx.fillRect(obs.x + 15, obs.y + 4, 6, 6);
    ctx.fillStyle = "#A9CBB7";
    ctx.fillRect(obs.x + 6, obs.y + 20, 12, 3);
  } else if (obs.kind === "monitor") {
    // Broken Monitor
    ctx.fillStyle = "#2E3A34";
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.w, obs.h - 8, 4);
    ctx.fill();
    // Cracked screen
    ctx.fillStyle = "#CBD5CE";
    ctx.fillRect(obs.x + 4, obs.y + 4, obs.w - 8, obs.h - 18);
    ctx.strokeStyle = "#2E3A34";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(obs.x + 8, obs.y + 6);
    ctx.lineTo(obs.x + 15, obs.y + 14);
    ctx.lineTo(obs.x + 12, obs.y + 19);
    ctx.lineTo(obs.x + 21, obs.y + 23);
    ctx.stroke();
    // Stand
    ctx.fillStyle = "#2E3A34";
    ctx.fillRect(obs.x + 12, obs.y + obs.h - 8, 8, 5);
    ctx.fillRect(obs.x + 6, obs.y + obs.h - 3, obs.w - 12, 3);
  } else if (obs.kind === "drone") {
    // Rogue Drone (duck under!)
    const hover = Math.sin(obs.phase) * 2.5;
    const dy = obs.y + hover;
    // Rotor blur
    ctx.fillStyle = "#8B5E3C";
    const rotorW = Math.sin(obs.phase * 3) > 0 ? 14 : 8;
    ctx.fillRect(obs.x + 2, dy, rotorW, 2.5);
    ctx.fillRect(obs.x + obs.w - rotorW - 2, dy, rotorW, 2.5);
    // Body
    ctx.fillStyle = "#2E3A34";
    ctx.beginPath();
    ctx.roundRect(obs.x + 5, dy + 4, obs.w - 10, obs.h - 7, 6);
    ctx.fill();
    // Warning amber-red eye
    ctx.fillStyle = "#D96B43";
    ctx.beginPath();
    ctx.arc(obs.x + 12, dy + 11, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Smog Cloud (duck under!)
    const drift = Math.sin(obs.phase) * 2;
    const sy = obs.y + drift;
    ctx.fillStyle = "#6B645C";
    ctx.beginPath();
    ctx.arc(obs.x + 11, sy + 13, 9, 0, Math.PI * 2);
    ctx.arc(obs.x + 21, sy + 9, 10, 0, Math.PI * 2);
    ctx.arc(obs.x + 31, sy + 13, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#D96B43";
    ctx.fillRect(obs.x + 12, sy + 11, 4, 2.5);
    ctx.fillRect(obs.x + 22, sy + 11, 4, 2.5);
  }
  ctx.restore();
}
