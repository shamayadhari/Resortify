export interface EcoBadgeOption {
  id: string;
  icon: string;
  label: string;
  bgClass: string;
  ringClass: string;
}

export const ECO_BADGES: EcoBadgeOption[] = [
  {
    id: "sprout",
    icon: "🌱",
    label: "Seedling",
    bgClass: "bg-[#E7EFE9]",
    ringClass: "ring-emerald/60",
  },
  {
    id: "fox",
    icon: "🦊",
    label: "Forest Fox",
    bgClass: "bg-[#F6E7DC]",
    ringClass: "ring-[#D48A5A]/65",
  },
  {
    id: "owl",
    icon: "🦉",
    label: "Night Owl",
    bgClass: "bg-[#F5EED8]",
    ringClass: "ring-[#C9A24D]/65",
  },
  {
    id: "herb",
    icon: "🌿",
    label: "Botanical",
    bgClass: "bg-[#E3EDE2]",
    ringClass: "ring-[#6E9E75]/65",
  },
  {
    id: "spark",
    icon: "⚡",
    label: "Clean Spark",
    bgClass: "bg-[#F7F1D5]",
    ringClass: "ring-[#D2B04C]/65",
  },
  {
    id: "cycle",
    icon: "♻️",
    label: "Circular",
    bgClass: "bg-[#E0F0EE]",
    ringClass: "ring-[#4D9E93]/65",
  },
];

export const ECO_BADGE_EVENT = "resortify:eco-badge-change";

function storageKey(userId?: string) {
  return userId ? `resortify_eco_badge_${userId}` : "resortify_eco_badge";
}

export function getSavedEcoBadge(userId?: string): EcoBadgeOption | null {
  if (typeof window === "undefined") return null;
  try {
    const id = window.localStorage.getItem(storageKey(userId));
    return ECO_BADGES.find((b) => b.id === id) ?? null;
  } catch {
    return null;
  }
}

export function saveEcoBadge(userId: string | undefined, badgeId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (badgeId) window.localStorage.setItem(storageKey(userId), badgeId);
    else window.localStorage.removeItem(storageKey(userId));
    window.dispatchEvent(new Event(ECO_BADGE_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}
