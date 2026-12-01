import { useEffect, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { resolveApiAssetUrl } from "@/lib/config";
import { ECO_BADGE_EVENT, getSavedEcoBadge, type EcoBadgeOption } from "@/lib/eco-badge";
import { cn } from "@/lib/utils";
import type { User } from "@/services/types";

export function initials(name?: string) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function UserAvatar({ user, src, className }: { user: User | null; src?: string | undefined; className?: string | undefined }) {
  const url = src ?? resolveApiAssetUrl(user?.avatarUrl);
  const [badge, setBadge] = useState<EcoBadgeOption | null>(() => getSavedEcoBadge(user?._id));

  useEffect(() => {
    const sync = () => setBadge(getSavedEcoBadge(user?._id));
    sync();
    window.addEventListener(ECO_BADGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ECO_BADGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [user?._id]);

  const avatar = (
    <Avatar className={cn("size-10 ring-2 ring-emerald/40 transition-all duration-200", badge?.ringClass, className)}>
      {url && <AvatarImage src={url} alt={user?.name ?? "Profile photo"} className="object-cover" />}
      <AvatarFallback
        key={badge?.id ?? "initials"}
        className={cn(
          "font-semibold text-secondary-foreground",
          badge && !url
            ? cn(badge.bgClass, "animate-[auth-pop-in_380ms_cubic-bezier(0.34,1.56,0.64,1)_both]")
            : "bg-secondary",
        )}
      >
        {badge && !url ? (
          <span role="img" aria-label={badge.label} className="select-none text-[1.3em] leading-none">
            {badge.icon}
          </span>
        ) : (
          initials(user?.name)
        )}
      </AvatarFallback>
    </Avatar>
  );

  if (url && badge) {
    return (
      <span className="relative inline-flex shrink-0">
        {avatar}
        <span
          key={badge.id}
          title={`Eco-Badge: ${badge.label}`}
          aria-label={`Eco-Badge: ${badge.label}`}
          className={cn(
            "absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-paper text-xs shadow-sm animate-[auth-pop-in_360ms_cubic-bezier(0.34,1.56,0.64,1)_both]",
            badge.bgClass,
          )}
        >
          {badge.icon}
        </span>
      </span>
    );
  }

  return avatar;
}
