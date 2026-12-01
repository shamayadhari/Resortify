import type { CSSProperties, ReactNode } from "react";

import heroImg from "@/assets/hero-sorting.jpg";
import { ApiStatusNotice } from "./ApiStatusNotice";
import { Logo } from "./Logo";

const BURST_PARTICLES = [
  { glyph: "🌿", left: "30%", top: "46%", bx: "-46px", by: "-68px", br: "-24deg", delay: "0ms" },
  { glyph: "✨", left: "44%", top: "42%", bx: "-18px", by: "-82px", br: "18deg", delay: "40ms" },
  { glyph: "♻️", left: "54%", top: "48%", bx: "24px", by: "-74px", br: "28deg", delay: "70ms" },
  { glyph: "🌱", left: "62%", top: "44%", bx: "52px", by: "-64px", br: "-18deg", delay: "30ms" },
  { glyph: "✨", left: "38%", top: "52%", bx: "-36px", by: "-52px", br: "22deg", delay: "90ms" },
  { glyph: "🌿", left: "58%", top: "54%", bx: "38px", by: "-58px", br: "32deg", delay: "60ms" },
  { glyph: "♻️", left: "49%", top: "50%", bx: "4px", by: "-88px", br: "-14deg", delay: "20ms" },
] as const;

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  compact = false,
  burstCount = 0,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  compact?: boolean;
  burstCount?: number;
}) {
  return (
    <div
      className={
        compact
          ? "grid min-h-screen lg:h-screen lg:grid-cols-[1fr_1.05fr] lg:overflow-hidden"
          : "grid min-h-screen lg:grid-cols-[1fr_1.05fr]"
      }
    >
      <div
        className={
          compact
            ? "flex flex-col justify-center px-8 py-4 lg:overflow-hidden lg:px-14"
            : "flex flex-col px-5 py-8 sm:px-10"
        }
      >
        {!compact && <Logo />}
        <div
          className={
            compact
              ? "mx-auto w-full max-w-md"
              : "mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10"
          }
        >
          {compact && <Logo compact animateMark className="mb-2" />}
          <h1
            className={
              compact
                ? "animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both] text-2xl font-semibold text-foreground md:text-3xl"
                : "animate-rise text-3xl font-semibold text-foreground md:text-4xl"
            }
          >
            {title}
          </h1>
          {subtitle && (
            <div
              className={
                compact
                  ? "mt-1 animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both] text-sm text-muted-foreground [animation-delay:40ms]"
                  : "mt-3 animate-rise text-muted-foreground [animation-delay:60ms]"
              }
            >
              {subtitle}
            </div>
          )}
          {compact ? <ApiStatusNotice compact /> : <ApiStatusNotice className="mt-6" />}
          <div className={compact ? "mt-3" : "mt-8 animate-rise [animation-delay:120ms]"}>
            {children}
          </div>
          {footer && (
            <div
              className={
                compact
                  ? "mt-3 animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both] text-xs text-muted-foreground sm:text-sm [animation-delay:320ms]"
                  : "mt-8 text-sm text-muted-foreground"
              }
            >
              {footer}
            </div>
          )}
        </div>
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <img
          src={heroImg}
          alt=""
          width={1600}
          height={1104}
          className={
            compact
              ? "absolute inset-0 size-full object-cover animate-[auth-hero-zoom_800ms_cubic-bezier(0.22,1,0.36,1)_both]"
              : "absolute inset-0 size-full object-cover"
          }
        />
        <div className="absolute inset-0 bg-forest/55" />

        {burstCount > 0 && (
          <div key={`burst-${burstCount}`} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
            {BURST_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                style={
                  {
                    left: p.left,
                    top: p.top,
                    animationDelay: p.delay,
                    "--bx": p.bx,
                    "--by": p.by,
                    "--br": p.br,
                  } as CSSProperties
                }
                className="absolute text-base animate-[leaf-burst_900ms_cubic-bezier(0.22,1,0.36,1)_both]"
              >
                {p.glyph}
              </span>
            ))}
          </div>
        )}

        <div className="absolute inset-x-10 bottom-10 z-10 max-w-md text-forest-foreground">
          <p className="font-display text-3xl leading-tight">“Waste” is mostly a lack of the right next owner.</p>
          <p className="mt-3 text-sm text-forest-foreground/75">Resortify matches every item with its best next life.</p>
        </div>
      </div>
    </div>
  );
}
