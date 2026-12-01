import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { AuthShell } from "@/components/site/AuthShell";
import { FormAlert, FormField } from "@/components/site/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { safeRedirect } from "@/lib/redirect";
import { hasDashboard } from "@/lib/roles";
import { loginSchema, type LoginInput } from "@/lib/validation";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined } => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Resortify" },
      { name: "description", content: "Sign in to your Resortify account." },
      { property: "og:title", content: "Sign in — Resortify" },
      { property: "og:description", content: "Access your Resortify dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Login,
});

const FIELD_ANIM = "animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both]";

function Login() {
  const { status, login } = useAuth();
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();

  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors } = form.formState;

  const mutation = useMutation({
    mutationFn: (v: LoginInput) => login(v.email, v.password),
    onSuccess: (user) => {
      if (!hasDashboard(user.role)) {
        navigate({ to: "/unauthorized", replace: true });
        return;
      }
      navigate({ to: safeRedirect(redirect), replace: true });
    },
  });

  if (status === "authenticated" && !mutation.isPending && !mutation.isSuccess) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <AuthShell
      compact
      title="Welcome back"
      subtitle="Sign in to continue giving things a second life."
      footer={
        <>
          New to Resortify?{" "}
          <Link to="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-2.5" noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
        {mutation.isError && <FormAlert compact>{mutation.error.message}</FormAlert>}
        <div className={`${FIELD_ANIM} [animation-delay:80ms]`}>
          <FormField compact id="email" label="Email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              className="h-9 transition-transform duration-150 focus:scale-[1.01]"
              aria-invalid={!!errors.email}
              {...form.register("email")}
            />
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:120ms]`}>
          <FormField compact id="password" label="Password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              className="h-9 transition-transform duration-150 focus:scale-[1.01]"
              aria-invalid={!!errors.password}
              {...form.register("password")}
            />
          </FormField>
        </div>
        <div className={`${FIELD_ANIM} [animation-delay:160ms]`}>
          <Button
            type="submit"
            variant="hero"
            size="xl"
            className="h-10 w-full transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01] active:scale-[0.97]"
            disabled={mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="animate-spin" />} Sign in
          </Button>
        </div>
      </form>
    </AuthShell>
  );
}
