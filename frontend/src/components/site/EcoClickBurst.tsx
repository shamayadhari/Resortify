import { useEffect, useRef, useState, type CSSProperties } from "react";

interface BurstParticle {
  id: string;
  kind: "ladybug" | "leaf" | "firefly" | "dew";
  cx: string;
  cy: string;
  cr: string;
}

interface ClickBurst {
  id: number;
  x: number;
  y: number;
  particles: BurstParticle[];
}

function createBurstParticles(baseId: number): BurstParticle[] {
  const vectors = [
    { kind: "leaf" as const, cx: "-22px", cy: "-28px", cr: "-32deg" },
    { kind: "firefly" as const, cx: "24px", cy: "-24px", cr: "28deg" },
    { kind: "ladybug" as const, cx: "-12px", cy: "18px", cr: "-18deg" },
    { kind: "dew" as const, cx: "18px", cy: "16px", cr: "38deg" },
  ];
  return vectors.map((v, idx) => ({
    id: `${baseId}-${idx}`,
    ...v,
  }));
}

export function EcoClickBurst() {
  const [bursts, setBursts] = useState<ClickBurst[]>([]);
  const nextIdRef = useRef(1);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reducedQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    const onClick = (e: MouseEvent) => {
      if (reducedQuery?.matches) return;
      // Ignore keyboard-synthesized clicks centered at (0, 0)
      if (e.detail === 0 && e.clientX === 0 && e.clientY === 0) return;

      const id = nextIdRef.current++;
      const burst: ClickBurst = {
        id,
        x: e.clientX,
        y: e.clientY,
        particles: createBurstParticles(id),
      };

      setBursts((prev) => [...prev.slice(-5), burst]);

      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 670);
    };

    window.addEventListener("click", onClick, { passive: true });
    return () => window.removeEventListener("click", onClick);
  }, []);

  if (bursts.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {bursts.map((b) => (
        <div key={b.id} className="absolute" style={{ left: b.x, top: b.y }}>
          {b.particles.map((p) => (
            <span
              key={p.id}
              style={{ "--cx": p.cx, "--cy": p.cy, "--cr": p.cr } as CSSProperties}
              className="absolute left-0 top-0 animate-[eco-click-burst_650ms_cubic-bezier(0.22,1,0.36,1)_forwards]"
            >
              {p.kind === "leaf" && <MiniLeafSvg />}
              {p.kind === "ladybug" && <MiniLadybugSvg />}
              {p.kind === "firefly" && <MiniFireflySvg />}
              {p.kind === "dew" && <MiniDewSvg />}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function MiniLeafSvg() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2.5 11.5C2.5 6.5 6 3 11.5 2.5C11 8 7.5 11.5 2.5 11.5Z" fill="#5CA371" stroke="#113C2B" strokeWidth="1.1" />
      <path d="M3 11L9 5" stroke="#DFF2E4" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

function MiniLadybugSvg() {
  return (
    <svg width="12" height="12" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="7" cy="7.5" r="4.2" fill="#D95D43" stroke="#113C2B" strokeWidth="1.1" />
      <circle cx="7" cy="3.2" r="1.6" fill="#113C2B" />
      <circle cx="5.4" cy="7.2" r="0.9" fill="#113C2B" />
      <circle cx="8.6" cy="7.8" r="0.9" fill="#113C2B" />
    </svg>
  );
}

function MiniFireflySvg() {
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="6" cy="6" r="4.8" fill="#E7C45A" fillOpacity="0.35" />
      <circle cx="6" cy="6" r="2.6" fill="#E7C45A" />
    </svg>
  );
}

function MiniDewSvg() {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="5" cy="5" r="3" fill="#8B5E3C" fillOpacity="0.7" />
    </svg>
  );
}
