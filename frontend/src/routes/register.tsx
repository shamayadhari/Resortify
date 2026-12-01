import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { AuthShell } from "@/components/site/AuthShell";
import { FormAlert, FormField } from "@/components/site/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import {
  REGISTRABLE_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  PARTNER_ROLES,
  type Role,
} from "@/lib/roles";
import { registerSchema, type RegisterInput } from "@/lib/validation";
import { useState } from "react";
import { NativeSelect } from "@/components/app/kit";
import { authService } from "@/services/auth.service";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create your account — Resortify" },
      {
        name: "description",
        content: "Join Resortify and give your electronics a responsible next life.",
      },
      { property: "og:title", content: "Join Resortify" },
      { property: "og:description", content: "Create a free Resortify account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Register,
});

const FIELD_ANIM = "animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both]";
const INPUT_POP = "h-9 transition-transform duration-150 focus:scale-[1.01]";

function Register() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>("citizen");
  const [burstCount, setBurstCount] = useState(0);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;
  const passwordValue = form.watch("password") ?? "";
  const passwordRules = [
    { label: "8+ chars", met: passwordValue.length >= 8 },
    { label: "1 letter", met: /[A-Za-z]/.test(passwordValue) },
    { label: "1 number", met: /[0-9]/.test(passwordValue) },
  ];
  const strengthScore = passwordRules.filter((r) => r.met).length;

  const mutation = useMutation({
    mutationFn: async (v: RegisterInput) => {
      await authService.register({ name: v.name, email: v.email, password: v.password, role });
      // The account is active straight away, so sign the person in.
      return login(v.email, v.password);
    },
    onSuccess: () => navigate({ to: "/dashboard", replace: true }),
  });

  if (status === "authenticated" && !mutation.isPending && !mutation.isSuccess)
    return <Navigate to="/dashboard" replace />;

  return (
    <AuthShell
      compact
      title="Join Resortify"
      subtitle="Choose how you will use Resortify. You can sign in right away."
      burstCount={burstCount}
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form
        className="space-y-2.5"
        noValidate
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      >
        {mutation.isError && <FormAlert compact>{mutation.error.message}</FormAlert>}
        <div className={`${FIELD_ANIM} [animation-delay:80ms]`}>
          <FormField
            compact
            id="role"
            label="I am joining as"
            hint={
              ROLE_DESCRIPTIONS[role] +
              (PARTNER_ROLES.includes(role)
                ? " Partner accounts are verified by our team before they can take actions."
                : "")
            }
          >
            <NativeSelect
              id="role"
              className={INPUT_POP}
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setBurstCount((c) => c + 1);
              }}
            >
              {REGISTRABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:120ms]`}>
          <FormField compact id="name" label="Full name" error={errors.name?.message}>
            <Input
              id="name"
              autoComplete="name"
              className={INPUT_POP}
              aria-invalid={!!errors.name}
              {...form.register("name")}
            />
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:160ms]`}>
          <FormField compact id="email" label="Email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              className={INPUT_POP}
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:200ms]`}>
          <FormField compact id="password" label="Password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              className={INPUT_POP}
              aria-invalid={!!errors.password}
              {...form.register("password")}
            />
            <div className="mt-1.5 grid grid-cols-3 gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((segment) => {
                const active = strengthScore >= segment;
                const color =
                  strengthScore === 1
                    ? "bg-moss"
                    : strengthScore === 2
                      ? "bg-emerald"
                      : "bg-primary";
                return (
                  <span
                    key={segment}
                    className={`h-1.5 rounded-full transition-all duration-300 ${active ? color : "bg-border/75"
                      }`}
                  />
                );
              })}
            </div>
            {!errors.password && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] leading-tight">
                {passwordRules.map((rule) => (
                  <span
                    key={rule.label}
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors duration-200 ${rule.met
                      ? "bg-emerald/15 font-medium text-forest"
                      : "text-muted-foreground"
                      }`}
                  >
                    {rule.met && (
                      <Check
                        className="size-3 text-emerald animate-[auth-pop-in_300ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
                        aria-hidden="true"
                      />
                    )}
                    {rule.label}
                  </span>
                ))}
              </div>
            )}
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:240ms]`}>
          <FormField
            compact
            id="confirmPassword"
            label="Confirm password"
            error={errors.confirmPassword?.message}
          >
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              className={INPUT_POP}
              aria-invalid={!!errors.confirmPassword}
              {...form.register("confirmPassword")}
            />
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:280ms]`}>
          <Button
            type="submit"
            variant="hero"
            size="xl"
            className="h-10 w-full transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01] active:scale-[0.97]"
            disabled={mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="animate-spin" />} Create account
          </Button>
        </div>
      </form>
    </AuthShell>
  );
}
