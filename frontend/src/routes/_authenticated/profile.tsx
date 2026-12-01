import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, Check, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { UserAvatar } from "@/components/app/UserAvatar";
import { FormAlert, FormField } from "@/components/site/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import {
  ECO_BADGES,
  ECO_BADGE_EVENT,
  getSavedEcoBadge,
  saveEcoBadge,
  type EcoBadgeOption,
} from "@/lib/eco-badge";
import { ROLE_LABELS } from "@/lib/roles";
import { cn } from "@/lib/utils";
import {
  changePasswordSchema,
  profileSchema,
  validateAvatarFile,
  type ChangePasswordInput,
  type ProfileInput,
} from "@/lib/validation";
import type { User } from "@/services/types";
import { userService } from "@/services/user.service";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — Resortify" },
      { name: "description", content: "Manage your Resortify profile, photo and password." },
      { property: "og:title", content: "Your profile — Resortify" },
      { property: "og:description", content: "Manage your Resortify profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
});

const POP_IN = "animate-[dash-pop-in_460ms_cubic-bezier(0.34,1.56,0.64,1)_both]";
const TACTILE_BTN = "transition-all duration-200 hover:scale-[1.02] active:scale-[0.97]";

function Profile() {
  const { user } = useAuth();
  const [badge, setBadge] = useState<EcoBadgeOption | null>(() => getSavedEcoBadge(user?._id));
  const [draft, setDraft] = useState<ProfileInput>({
    name: user?.name ?? "",
    phone: user?.phone ?? "",
    line1: user?.address?.line1 ?? "",
    city: user?.address?.city ?? "",
    state: user?.address?.state ?? "",
    pincode: user?.address?.pincode ?? "",
  });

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

  useEffect(() => {
    if (!user) return;
    setDraft({
      name: user.name ?? "",
      phone: user.phone ?? "",
      line1: user.address?.line1 ?? "",
      city: user.address?.city ?? "",
      state: user.address?.state ?? "",
      pincode: user.address?.pincode ?? "",
    });
  }, [user]);

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 md:px-10 md:py-12">
      <div className={POP_IN} style={{ animationDelay: "0ms" }}>
        <p className="eyebrow text-[#8B5E3C]">Your corner</p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground md:text-4xl">Your profile</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Keep your doorstep pickup details and cozy Eco-Badge just how you like them.
        </p>
      </div>

      <div className="mt-6 space-y-6">
        <ProfileStrengthBar user={user} badge={badge} draft={draft} delayMs={50} />
        <AvatarCard user={user} badge={badge} delayMs={100} />
        <DetailsCard user={user} delayMs={150} onDraftChange={setDraft} />
        <PasswordCard delayMs={200} />
      </div>
    </div>
  );
}

function ProfileStrengthBar({
  user,
  badge,
  draft,
  delayMs,
}: {
  user: User;
  badge: EcoBadgeOption | null;
  draft: ProfileInput;
  delayMs: number;
}) {
  const checks = [
    { label: "Name", done: draft.name.trim().length >= 2 },
    { label: "Photo / Badge", done: Boolean(user.avatarUrl || badge) },
    { label: "Mobile", done: (draft.phone ?? "").trim().length >= 8 },
    { label: "Address", done: (draft.line1 ?? "").trim().length >= 3 },
    { label: "City", done: (draft.city ?? "").trim().length >= 2 },
    { label: "State", done: (draft.state ?? "").trim().length >= 2 },
    { label: "PIN", done: /^\d{6}$/.test((draft.pincode ?? "").trim()) },
  ];
  const completed = checks.filter((c) => c.done).length;
  const pct = Math.round((completed / checks.length) * 100);

  return (
    <section
      className={cn(
        "rounded-3xl border border-[rgba(139,94,60,0.24)] border-l-4 border-l-[#8B5E3C] bg-[#F3ECE0]/65 p-5 shadow-soft md:px-7 md:py-5",
        POP_IN,
      )}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-[#F3ECE0] border border-[#8B5E3C]/25 text-[#8B5E3C]">
            <Sparkles className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Pickup readiness</h2>
            <p className="text-xs text-[#5C3B22]/85">
              {completed === checks.length
                ? "You're all set — couriers and local recyclers have everything they need."
                : `Just ${checks.length - completed} more detail${checks.length - completed === 1 ? "" : "s"} so pickups run smoothly`}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#8B5E3C] px-3 py-1 text-xs font-bold text-[#FBF9F4] tabular-nums shadow-sm">
          {completed}/{checks.length} · {pct}%
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E6DDD0]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#8B5E3C] via-[#C86D51] to-[#D49A3A] transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {checks.map((item) => (
          <span
            key={item.label}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all duration-200",
              item.done
                ? "border-[#8B5E3C]/35 bg-[#F3ECE0] text-[#5C3B22]"
                : "border-[rgba(139,94,60,0.2)] bg-[#FBF9F4] text-muted-foreground",
            )}
          >
            <Check className={cn("size-3", item.done ? "text-[#C86D51]" : "opacity-35")} />
            {item.label}
          </span>
        ))}
      </div>
    </section>
  );
}

function Card({
  title,
  description,
  delayMs = 0,
  children,
}: {
  title: string;
  description?: string | undefined;
  delayMs?: number | undefined;
  children: ReactNode;
}) {
  return (
    <section
      className={cn("rounded-3xl border border-[rgba(139,94,60,0.22)] bg-paper p-6 shadow-soft md:p-8", POP_IN)}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function AvatarCard({
  user,
  badge,
  delayMs,
}: {
  user: User;
  badge: EcoBadgeOption | null;
  delayMs: number;
}) {
  const { setUser } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | undefined>();
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const mutation = useMutation({
    mutationFn: (f: File) => userService.uploadAvatar(f),
    onSuccess: (updated) => {
      setUser(updated);
      setFile(null);
      toast.success("Profile photo updated");
    },
  });

  const toggleBadge = (b: EcoBadgeOption) => {
    const nextId = badge?.id === b.id ? null : b.id;
    saveEcoBadge(user._id, nextId);
    toast.success(nextId ? `Eco-Badge set to ${b.icon} ${b.label}` : "Eco-Badge cleared");
  };

  return (
    <Card
      title="Profile photo"
      description="Upload a photo (JPG, PNG or WebP, up to 2 MB) or pick an instant Eco-Badge."
      delayMs={delayMs}
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <UserAvatar user={user} src={preview} className="size-24 text-2xl" />
        <div className="flex-1 space-y-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label="Choose a profile photo"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (!f) return;
              const err = validateAvatarFile(f);
              setFileError(err);
              setFile(err ? null : f);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="soft" className={TACTILE_BTN} onClick={() => inputRef.current?.click()}>
              <Camera /> Choose photo
            </Button>
            {file && (
              <>
                <Button
                  type="button"
                  variant="hero"
                  className={TACTILE_BTN}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate(file)}
                >
                  {mutation.isPending && <Loader2 className="animate-spin" />} Save photo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className={TACTILE_BTN}
                  disabled={mutation.isPending}
                  onClick={() => setFile(null)}
                >
                  Cancel
                </Button>
              </>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs">
              <span className="font-semibold text-foreground">Quick Eco-Badge</span>
              <span className="text-muted-foreground">
                {badge ? `${badge.label} active` : "Tap one to personalize"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {ECO_BADGES.map((b) => {
                const active = badge?.id === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBadge(b)}
                    aria-pressed={active}
                    title={active ? `Remove ${b.label} badge` : `Use ${b.label} badge`}
                    className={cn(
                      "flex size-10 items-center justify-center rounded-full border text-lg transition-all duration-200 hover:scale-110 active:scale-95",
                      b.bgClass,
                      active
                        ? cn("border-forest ring-2 shadow-sm scale-105 animate-[auth-pop-in_320ms_cubic-bezier(0.34,1.56,0.64,1)]", b.ringClass)
                        : "border-border/80 opacity-85 hover:opacity-100",
                    )}
                  >
                    <span role="img" aria-label={b.label}>
                      {b.icon}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {fileError && <p className="text-xs font-medium text-destructive">{fileError}</p>}
          {mutation.isError && <p className="text-xs font-medium text-destructive">{mutation.error.message}</p>}
        </div>
      </div>
    </Card>
  );
}

function DetailsCard({
  user,
  delayMs,
  onDraftChange,
}: {
  user: User;
  delayMs: number;
  onDraftChange: (draft: ProfileInput) => void;
}) {
  const { setUser } = useAuth();
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name ?? "",
      phone: user.phone ?? "",
      line1: user.address?.line1 ?? "",
      city: user.address?.city ?? "",
      state: user.address?.state ?? "",
      pincode: user.address?.pincode ?? "",
    },
  });
  const { errors, isDirty } = form.formState;

  useEffect(() => {
    const subscription = form.watch((values) => {
      onDraftChange({
        name: values.name ?? "",
        phone: values.phone ?? "",
        line1: values.line1 ?? "",
        city: values.city ?? "",
        state: values.state ?? "",
        pincode: values.pincode ?? "",
      });
    });
    return () => subscription.unsubscribe();
  }, [form, onDraftChange]);

  const mutation = useMutation({
    mutationFn: (v: ProfileInput) =>
      userService.updateProfile({
        name: v.name,
        phone: v.phone,
        address: { line1: v.line1, city: v.city, state: v.state, pincode: v.pincode },
      }),
    onSuccess: (updated, v) => {
      setUser(updated);
      form.reset(v);
      toast.success("Profile saved");
    },
  });

  return (
    <Card title="Where we can reach you" description="Used only to match nearby partners and pre-fill pickup requests." delayMs={delayMs}>
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[rgba(139,94,60,0.2)] bg-[#F3ECE0]/85 px-4 py-3 text-sm">
        <span className="font-semibold text-foreground">{user.email}</span>
        <span className="ml-auto rounded-full border border-[#C86D51]/30 bg-[#C86D51]/12 px-2.5 py-0.5 text-xs font-semibold text-[#8F3F26]">
          {ROLE_LABELS[user.role] ?? user.role}
        </span>
      </div>
      <form className="grid gap-5 sm:grid-cols-2" noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
        {mutation.isError && <div className="sm:col-span-2"><FormAlert>{mutation.error.message}</FormAlert></div>}
        <FormField id="name" label="Full name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
        </FormField>
        <FormField id="phone" label="Mobile number" error={errors.phone?.message} hint="Optional. Used by collection partners from Phase 2.">
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...form.register("phone")} />
        </FormField>
        <div className="sm:col-span-2">
          <FormField id="line1" label="Address" error={errors.line1?.message}>
            <Input id="line1" autoComplete="street-address" {...form.register("line1")} />
          </FormField>
        </div>
        <FormField id="city" label="City" error={errors.city?.message}>
          <Input id="city" autoComplete="address-level2" {...form.register("city")} />
        </FormField>
        <FormField id="state" label="State" error={errors.state?.message}>
          <Input id="state" autoComplete="address-level1" {...form.register("state")} />
        </FormField>
        <FormField id="pincode" label="PIN code" error={errors.pincode?.message}>
          <Input id="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} aria-invalid={!!errors.pincode} {...form.register("pincode")} />
        </FormField>
        <div className="flex items-end sm:justify-end">
          <Button type="submit" variant="hero" className={TACTILE_BTN} disabled={mutation.isPending || !isDirty}>
            {mutation.isPending && <Loader2 className="animate-spin" />} Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard({ delayMs }: { delayMs: number }) {
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;
  const mutation = useMutation({
    mutationFn: (v: ChangePasswordInput) =>
      userService.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: (res) => {
      form.reset();
      toast.success(res.message || "Password changed");
    },
  });

  return (
    <Card title="Change password" delayMs={delayMs}>
      <form className="grid gap-5 sm:grid-cols-3" noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
        {mutation.isError && <div className="sm:col-span-3"><FormAlert>{mutation.error.message}</FormAlert></div>}
        <FormField id="currentPassword" label="Current password" error={errors.currentPassword?.message}>
          <Input id="currentPassword" type="password" autoComplete="current-password" {...form.register("currentPassword")} />
        </FormField>
        <FormField id="newPassword" label="New password" error={errors.newPassword?.message}>
          <Input id="newPassword" type="password" autoComplete="new-password" {...form.register("newPassword")} />
        </FormField>
        <FormField id="confirmPassword" label="Confirm new password" error={errors.confirmPassword?.message}>
          <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
        </FormField>
        <div className="sm:col-span-3 flex justify-end">
          <Button type="submit" variant="hero" className={TACTILE_BTN} disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" />} Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}
