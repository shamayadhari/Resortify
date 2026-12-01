import { useState, type CSSProperties } from "react";

interface CritterSpec {
  id: string;
  kind: "ladybug" | "beetle";
  label: string;
  patrolClass: string;
}

type FloraKind = "daisy" | "poppy" | "buttercup" | "clover" | "grass" | "tallGrass";

interface MeadowFloraSpec {
  id: string;
  kind: FloraKind;
  left: string;
  heightPx: number;
  durationSec: number;
  delaySec: number;
  curve: -1 | 0 | 1;
  sparkle: "✨" | "🌸";
  label: string;
  zLayer: "z-10" | "z-30";
}

const CRITTERS: readonly CritterSpec[] = [
  {
    id: "ladybug-left",
    kind: "ladybug",
    label: "Terracotta ladybug",
    patrolClass: "animate-[critter-patrol-a_22s_linear_infinite]",
  },
  {
    id: "beetle-right",
    kind: "beetle",
    label: "Leaf beetle",
    patrolClass: "animate-[critter-patrol-b_26s_linear_infinite]",
  },
  {
    id: "ladybug-mid",
    kind: "ladybug",
    label: "Garden ladybug",
    patrolClass: "animate-[critter-patrol-c_32s_linear_infinite]",
  },
];

// 32 layered wildflowers, clover puffs, and grass tufts spanning across the full footer horizon
const MEADOW_FLORA: readonly MeadowFloraSpec[] = [
  { id: "m-1", kind: "grass", left: "1.8%", heightPx: 18, durationSec: 3.6, delaySec: -0.3, curve: -1, sparkle: "✨", label: "Meadow grass", zLayer: "z-10" },
  { id: "m-2", kind: "daisy", left: "4.6%", heightPx: 32, durationSec: 4.4, delaySec: -1.4, curve: 1, sparkle: "✨", label: "Cream daisy", zLayer: "z-10" },
  { id: "m-3", kind: "clover", left: "7.8%", heightPx: 22, durationSec: 3.9, delaySec: -2.2, curve: 0, sparkle: "🌸", label: "Sage clover", zLayer: "z-30" },
  { id: "m-4", kind: "buttercup", left: "10.6%", heightPx: 28, durationSec: 4.2, delaySec: -0.8, curve: -1, sparkle: "✨", label: "Butter-yellow wildflower", zLayer: "z-10" },
  { id: "m-5", kind: "tallGrass", left: "13.5%", heightPx: 25, durationSec: 3.7, delaySec: -1.9, curve: 1, sparkle: "✨", label: "Tall grass tuft", zLayer: "z-10" },
  { id: "m-6", kind: "poppy", left: "16.8%", heightPx: 38, durationSec: 4.9, delaySec: -2.7, curve: -1, sparkle: "🌸", label: "Coral poppy", zLayer: "z-10" },
  { id: "m-7", kind: "grass", left: "19.6%", heightPx: 15, durationSec: 3.5, delaySec: -0.5, curve: 0, sparkle: "✨", label: "Grass blades", zLayer: "z-30" },
  { id: "m-8", kind: "daisy", left: "22.9%", heightPx: 30, durationSec: 4.5, delaySec: -1.2, curve: 1, sparkle: "✨", label: "Ivory daisy", zLayer: "z-10" },
  { id: "m-9", kind: "clover", left: "26.2%", heightPx: 24, durationSec: 4.0, delaySec: -3.1, curve: -1, sparkle: "🌸", label: "Mint clover puff", zLayer: "z-10" },
  { id: "m-10", kind: "buttercup", left: "29.4%", heightPx: 35, durationSec: 4.7, delaySec: -1.7, curve: 1, sparkle: "✨", label: "Buttercup bloom", zLayer: "z-10" },
  { id: "m-11", kind: "tallGrass", left: "32.5%", heightPx: 22, durationSec: 3.8, delaySec: -2.5, curve: 0, sparkle: "✨", label: "Meadow tuft", zLayer: "z-30" },
  { id: "m-12", kind: "poppy", left: "35.8%", heightPx: 41, durationSec: 5.3, delaySec: -0.9, curve: 1, sparkle: "🌸", label: "Terracotta poppy", zLayer: "z-10" },
  { id: "m-13", kind: "grass", left: "38.9%", heightPx: 16, durationSec: 3.6, delaySec: -2.0, curve: -1, sparkle: "✨", label: "Meadow grass", zLayer: "z-10" },
  { id: "m-14", kind: "daisy", left: "42.1%", heightPx: 29, durationSec: 4.3, delaySec: -3.4, curve: 0, sparkle: "✨", label: "Wild daisy", zLayer: "z-10" },
  { id: "m-15", kind: "clover", left: "45.3%", heightPx: 21, durationSec: 4.1, delaySec: -1.1, curve: 1, sparkle: "🌸", label: "Clover cluster", zLayer: "z-30" },
  { id: "m-16", kind: "buttercup", left: "48.6%", heightPx: 34, durationSec: 4.8, delaySec: -2.9, curve: -1, sparkle: "✨", label: "Golden buttercup", zLayer: "z-10" },
  { id: "m-17", kind: "tallGrass", left: "51.8%", heightPx: 26, durationSec: 3.9, delaySec: -0.4, curve: 1, sparkle: "✨", label: "Forest blades", zLayer: "z-10" },
  { id: "m-18", kind: "poppy", left: "54.9%", heightPx: 39, durationSec: 5.1, delaySec: -1.8, curve: -1, sparkle: "🌸", label: "Terracotta bloom", zLayer: "z-10" },
  { id: "m-19", kind: "grass", left: "58.1%", heightPx: 14, durationSec: 3.5, delaySec: -2.6, curve: 0, sparkle: "✨", label: "Meadow tuft", zLayer: "z-30" },
  { id: "m-20", kind: "daisy", left: "61.4%", heightPx: 33, durationSec: 4.6, delaySec: -0.7, curve: 1, sparkle: "✨", label: "Garden daisy", zLayer: "z-10" },
  { id: "m-21", kind: "clover", left: "64.6%", heightPx: 25, durationSec: 4.2, delaySec: -3.3, curve: -1, sparkle: "🌸", label: "Sage clover", zLayer: "z-10" },
  { id: "m-22", kind: "buttercup", left: "67.8%", heightPx: 31, durationSec: 4.5, delaySec: -1.5, curve: 0, sparkle: "✨", label: "Butter-yellow bloom", zLayer: "z-10" },
  { id: "m-23", kind: "tallGrass", left: "70.9%", heightPx: 23, durationSec: 3.7, delaySec: -2.3, curve: 1, sparkle: "✨", label: "Meadow reeds", zLayer: "z-30" },
  { id: "m-24", kind: "poppy", left: "74.1%", heightPx: 42, durationSec: 5.4, delaySec: -1.0, curve: 1, sparkle: "🌸", label: "Coral wild poppy", zLayer: "z-10" },
  { id: "m-25", kind: "grass", left: "77.4%", heightPx: 17, durationSec: 3.6, delaySec: -2.8, curve: -1, sparkle: "✨", label: "Grass blades", zLayer: "z-10" },
  { id: "m-26", kind: "daisy", left: "80.6%", heightPx: 29, durationSec: 4.4, delaySec: -0.6, curve: 0, sparkle: "✨", label: "Cream daisy", zLayer: "z-10" },
  { id: "m-27", kind: "clover", left: "83.8%", heightPx: 23, durationSec: 4.0, delaySec: -1.9, curve: 1, sparkle: "🌸", label: "Clover blossom", zLayer: "z-30" },
  { id: "m-28", kind: "buttercup", left: "87.0%", heightPx: 36, durationSec: 4.9, delaySec: -3.0, curve: -1, sparkle: "✨", label: "Soft buttercup", zLayer: "z-10" },
  { id: "m-29", kind: "tallGrass", left: "90.1%", heightPx: 24, durationSec: 3.8, delaySec: -1.3, curve: 1, sparkle: "✨", label: "Grass tuft", zLayer: "z-10" },
  { id: "m-30", kind: "poppy", left: "93.2%", heightPx: 35, durationSec: 5.0, delaySec: -2.4, curve: -1, sparkle: "🌸", label: "Garden poppy", zLayer: "z-10" },
  { id: "m-31", kind: "daisy", left: "96.1%", heightPx: 26, durationSec: 4.3, delaySec: -0.8, curve: 1, sparkle: "✨", label: "Ivory daisy", zLayer: "z-10" },
  { id: "m-32", kind: "grass", left: "98.3%", heightPx: 16, durationSec: 3.5, delaySec: -1.7, curve: 0, sparkle: "✨", label: "Meadow grass", zLayer: "z-30" },
];

export function FooterCritters() {
  const [hopIds, setHopIds] = useState<Record<string, number>>({});

  const triggerHop = (id: string) => {
    setHopIds((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    window.setTimeout(() => {
      setHopIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 540);
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-full z-20 h-11 overflow-x-clip overflow-y-visible"
    >
      {/* Rich botanical horizon band right where cream meets deep forest green */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#1E563B]/40 via-[#2E6B4B]/55 to-[#1E563B]/40" />

      {/* Gently waving dense meadow flora */}
      {MEADOW_FLORA.map((fl) => {
        const bouncing = Boolean(hopIds[fl.id]);
        const burstKey = hopIds[fl.id] ?? 0;

        return (
          <div key={fl.id} style={{ left: fl.left }} className={`absolute bottom-0 -translate-x-1/2 ${fl.zLayer}`}>
            <button
              type="button"
              tabIndex={-1}
              aria-label={fl.label}
              onMouseEnter={() => triggerHop(fl.id)}
              onClick={() => triggerHop(fl.id)}
              className={`pointer-events-auto relative block origin-bottom cursor-pointer transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${bouncing ? "-translate-y-2 scale-125" : "translate-y-0 hover:-translate-y-1 hover:scale-110"
                }`}
            >
              {bouncing && (
                <span
                  key={burstKey}
                  style={{ "--bx": "-2px", "--by": "-26px", "--br": "20deg" } as CSSProperties}
                  className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] leading-none animate-[leaf-burst_560ms_ease-out_forwards]"
                >
                  {fl.sparkle}
                </span>
              )}
              <span
                style={{
                  animation: `meadow-breeze-sway ${fl.durationSec}s ease-in-out ${fl.delaySec}s infinite`,
                }}
                className="block origin-bottom"
              >
                <MeadowFloraSvg kind={fl.kind} heightPx={fl.heightPx} curve={fl.curve} />
              </span>
            </button>
          </div>
        );
      })}

      {/* Strolling garden critters moving right through the meadow */}
      {CRITTERS.map((c) => {
        const hopping = Boolean(hopIds[c.id]);
        const burstKey = hopIds[c.id] ?? 0;

        return (
          <div key={c.id} className={`absolute bottom-0 z-20 ${c.patrolClass}`}>
            <button
              type="button"
              tabIndex={-1}
              aria-label={c.label}
              onMouseEnter={() => triggerHop(c.id)}
              onClick={() => triggerHop(c.id)}
              className={`pointer-events-auto relative block cursor-pointer p-0.5 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${hopping ? "-translate-y-4 scale-125" : "translate-y-0 hover:-translate-y-2"
                }`}
            >
              {hopping && (
                <span
                  key={burstKey}
                  style={{ "--bx": "2px", "--by": "-24px", "--br": "16deg" } as CSSProperties}
                  className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 text-xs leading-none animate-[leaf-burst_560ms_ease-out_forwards]"
                >
                  🌿
                </span>
              )}
              <span className="block animate-[critter-wiggle_420ms_ease-in-out_infinite]">
                {c.kind === "ladybug" ? <LadybugSvg /> : <LeafBeetleSvg />}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function MeadowFloraSvg({
  kind,
  heightPx,
  curve,
}: {
  kind: FloraKind;
  heightPx: number;
  curve: -1 | 0 | 1;
}) {
  const widthPx = Math.round(heightPx * 0.72);
  const ctrlX = 12 + curve * 3.5;

  if (kind === "grass" || kind === "tallGrass") {
    return (
      <svg width={widthPx + 8} height={heightPx} viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M13 26C11.5 17 8 10 4 5" stroke="#113C2B" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M13 26C12.8 16 13.5 9 13 2.2" stroke="#1E563B" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M13 26C14.8 17 17.8 11 22 6.5" stroke="#3D825D" strokeWidth="1.5" strokeLinecap="round" />
        {kind === "tallGrass" && (
          <path d="M13 26C9.5 19 6 15 2 12" stroke="#4D9464" strokeWidth="1.3" strokeLinecap="round" />
        )}
      </svg>
    );
  }

  if (kind === "daisy") {
    return (
      <svg width={widthPx + 4} height={heightPx} viewBox="0 0 24 38" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d={`M12 38Q${ctrlX} 24 12 10`} stroke="#1E563B" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 26C9 24.5 7.5 22.5 6.5 21" stroke="#2E6B4B" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M12 29C14.5 27.5 16 26 17 24.5" stroke="#2E6B4B" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="12" cy="5.8" r="2.3" fill="#FBF9F4" stroke="#8B5E3C" strokeWidth="0.7" />
        <circle cx="16" cy="8.2" r="2.3" fill="#FBF9F4" stroke="#8B5E3C" strokeWidth="0.7" />
        <circle cx="14.6" cy="12.5" r="2.3" fill="#FBF9F4" stroke="#8B5E3C" strokeWidth="0.7" />
        <circle cx="9.4" cy="12.5" r="2.3" fill="#FBF9F4" stroke="#8B5E3C" strokeWidth="0.7" />
        <circle cx="8" cy="8.2" r="2.3" fill="#FBF9F4" stroke="#8B5E3C" strokeWidth="0.7" />
        <circle cx="12" cy="9.4" r="2.7" fill="#E8BC4B" />
      </svg>
    );
  }

  if (kind === "buttercup") {
    return (
      <svg width={widthPx + 4} height={heightPx} viewBox="0 0 24 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d={`M12 36Q${ctrlX} 23 12 10`} stroke="#1E563B" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 24C9.5 22.5 8 21 7 19" stroke="#3D825D" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="12" cy="6" r="2.5" fill="#F6DF87" stroke="#B8862D" strokeWidth="0.7" />
        <circle cx="15.4" cy="8.6" r="2.5" fill="#F6DF87" stroke="#B8862D" strokeWidth="0.7" />
        <circle cx="14" cy="12.4" r="2.5" fill="#F6DF87" stroke="#B8862D" strokeWidth="0.7" />
        <circle cx="10" cy="12.4" r="2.5" fill="#F6DF87" stroke="#B8862D" strokeWidth="0.7" />
        <circle cx="8.6" cy="8.6" r="2.5" fill="#F6DF87" stroke="#B8862D" strokeWidth="0.7" />
        <circle cx="12" cy="9.6" r="2.2" fill="#D48A3B" />
      </svg>
    );
  }

  if (kind === "poppy") {
    return (
      <svg width={widthPx + 4} height={heightPx} viewBox="0 0 24 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d={`M12 40Q${ctrlX} 26 12 11`} stroke="#1E563B" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 27C14.8 25.2 16.4 23.5 17.5 21.5" stroke="#2E6B4B" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M6.5 9.2C6.8 5 9.4 3.2 12 4.6C14.6 3.2 17.2 5 17.5 9.2C17.5 12.4 15 14.2 12 14.2C9 14.2 6.5 12.4 6.5 9.2Z" fill="#E07A5F" stroke="#113C2B" strokeWidth="1.1" />
        <circle cx="12" cy="9.5" r="2.2" fill="#2A241E" />
      </svg>
    );
  }

  // Sage-mint clover cluster
  return (
    <svg width={widthPx + 5} height={heightPx} viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d={`M12 28Q${ctrlX} 20 12 10`} stroke="#1E563B" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8.8" cy="9.2" r="3.4" fill="#7EC492" stroke="#113C2B" strokeWidth="1" />
      <circle cx="15.2" cy="9.2" r="3.4" fill="#7EC492" stroke="#113C2B" strokeWidth="1" />
      <circle cx="12" cy="5.6" r="3.4" fill="#98D8AA" stroke="#113C2B" strokeWidth="1" />
      <circle cx="12" cy="8.8" r="1.4" fill="#FBF9F4" />
    </svg>
  );
}

function LadybugSvg() {
  return (
    <svg width="19" height="16" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M5 14L3.5 17M10 14.5L9.5 17.5M14.5 14L16 17" stroke="#113C2B" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M17.5 8.5C19 6.5 20 6 21 6.5M17.5 10.5C19 10 20 10.5 20.5 11.5" stroke="#113C2B" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M3 13.5C3 7.5 7 4 12 4C16 4 18 7.5 18 13.5H3Z" fill="#D95D43" stroke="#113C2B" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="17.2" cy="11.2" r="2.6" fill="#113C2B" />
      <circle cx="8.5" cy="8.5" r="1.35" fill="#113C2B" />
      <circle cx="12.5" cy="7.5" r="1.2" fill="#113C2B" />
      <circle cx="11" cy="11.2" r="1.1" fill="#113C2B" />
    </svg>
  );
}

function LeafBeetleSvg() {
  return (
    <svg width="19" height="16" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M5.5 14L4 17M10.5 14.5L10 17.5M14.5 14L16 17" stroke="#113C2B" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M17.5 8.5C19 6.5 20.2 6.2 21 6.8" stroke="#113C2B" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M3 13.5C3 7.8 7 4.2 12.2 4.2C16.2 4.2 18 7.8 18 13.5H3Z" fill="#5CA371" stroke="#113C2B" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6.2 10.5C8.5 8.5 11.5 8 14.2 8.5" stroke="#DFF2E4" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="17.3" cy="11.2" r="2.4" fill="#113C2B" />
    </svg>
  );
}
