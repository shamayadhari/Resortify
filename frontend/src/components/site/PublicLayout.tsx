import type { ReactNode } from "react";

import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

export function PublicLayout({
  children,
  showFooterCritters = false,
}: {
  children: ReactNode;
  showFooterCritters?: boolean | undefined;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter showCritters={showFooterCritters} />
    </div>
  );
}

export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="bg-hero overflow-x-clip border-b border-border/60">
      <div key={title} className="container-page mx-auto max-w-3xl py-16 text-center md:py-24">
        <p className="eyebrow animate-[hero-slide-left_650ms_cubic-bezier(0.22,1,0.36,1)_both]">
          {eyebrow}
        </p>
        <h1 className="mt-4 animate-[hero-slide-left_650ms_cubic-bezier(0.22,1,0.36,1)_both] text-4xl font-semibold leading-[1.05] text-foreground [animation-delay:90ms] md:text-6xl">
          {title}
        </h1>
        <div
          aria-hidden="true"
          className="mx-auto mt-5 h-1 w-16 origin-center rounded-full bg-emerald-700/70 animate-[hero-pill-expand_500ms_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:280ms]"
        />
        {children && (
          <div className="mx-auto mt-5 max-w-2xl animate-[hero-slide-left_650ms_cubic-bezier(0.22,1,0.36,1)_both] text-lg leading-relaxed text-muted-foreground [animation-delay:180ms]">
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
