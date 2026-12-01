import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { ApiStatusNotice } from "@/components/site/ApiStatusNotice";
import { FormAlert, FormField } from "@/components/site/FormField";
import { PageIntro, PublicLayout } from "@/components/site/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { contactSchema, type ContactInput } from "@/lib/validation";
import { contactService } from "@/services/contact.service";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Resortify" },
      { name: "description", content: "Questions, partnership ideas or feedback for Resortify? Send us a message." },
      { property: "og:title", content: "Contact Resortify" },
      { property: "og:description", content: "Reach the Resortify team about partnerships, feedback or support." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Contact,
});

const TOPICS = [
  {
    label: "Partner onboarding",
    starter: "[Partner onboarding] I'd like to register as a verified dealer, recycler, or collection partner.",
  },
  {
    label: "Bulk e-waste pickup",
    starter: "[Bulk e-waste pickup] We'd like to coordinate a multi-item collection for our office or campus.",
  },
  {
    label: "NGO / Community drive",
    starter: "[NGO / Community drive] We want to share device needs or host a local donation drive.",
  },
  {
    label: "General question",
    starter: "[General question] I have a question about how Resortify works.",
  },
] as const;

const STARTER_SET = new Set<string>(TOPICS.map((t) => t.starter));

function Contact() {
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const form = useForm<ContactInput>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", message: "" },
  });
  const mutation = useMutation({
    mutationFn: contactService.send,
    onSuccess: () => {
      form.reset();
      setSelectedTopic(null);
    },
  });
  const { errors } = form.formState;

  const handleSelectTopic = (label: string, starter: string) => {
    const isSame = selectedTopic === label;
    setSelectedTopic(isSame ? null : label);
    const current = form.getValues("message").trim();
    if (isSame) {
      if (STARTER_SET.has(current)) form.setValue("message", "", { shouldDirty: true });
      return;
    }
    if (!current || STARTER_SET.has(current)) {
      form.setValue("message", starter, { shouldDirty: true, shouldValidate: true });
    } else if (!current.startsWith(`[${label}]`)) {
      const stripped = current.replace(/^\[[^\]]+\]\s*/, "");
      form.setValue("message", `[${label}] ${stripped}`, { shouldDirty: true, shouldValidate: true });
    }
  };

  return (
    <PublicLayout>
      <PageIntro eyebrow="Contact" title="Let's talk.">
        <p>Scrap dealer, recycler, NGO, college or curious citizen: we'd love to hear from you.</p>
      </PageIntro>
      <section className="container-page py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-border bg-paper p-6 shadow-soft md:p-10">
          <ApiStatusNotice className="mb-6" />

          {mutation.isSuccess ? (
            <div className="rounded-2xl border border-emerald/45 bg-[#E7EFE9]/80 p-6 text-center animate-[auth-field-in_420ms_cubic-bezier(0.22,1,0.36,1)_both]">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-forest text-forest-foreground animate-[auth-pop-in_450ms_cubic-bezier(0.34,1.56,0.64,1)_both]">
                <CheckCircle2 className="size-6" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold text-foreground">
                Message received
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {mutation.data.message || "Thanks! Your message has been sent and our team will reply soon."}
              </p>
              <Button
                type="button"
                variant="soft"
                className="mt-5"
                onClick={() => mutation.reset()}
              >
                Send another message
              </Button>
            </div>
          ) : (
            <>
              {mutation.isError && (
                <div className="mb-5">
                  <FormAlert>{mutation.error.message}</FormAlert>
                </div>
              )}

              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-forest/75">
                  Quick topic
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Inquiry topics">
                  {TOPICS.map((topic) => {
                    const active = selectedTopic === topic.label;
                    return (
                      <button
                        key={topic.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectTopic(topic.label, topic.starter)}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                          active
                            ? "border-forest bg-forest text-forest-foreground shadow-soft animate-[auth-pop-in_260ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
                            : "border-border bg-background text-foreground/85 hover:border-emerald/50 hover:bg-[#E7EFE9]/70"
                        }`}
                      >
                        {topic.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form className="space-y-5" noValidate onSubmit={form.handleSubmit((v) => mutation.mutate(v))}>
                <FormField id="name" label="Your name" error={errors.name?.message}>
                  <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
                </FormField>
                <FormField id="email" label="Email" error={errors.email?.message}>
                  <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
                </FormField>
                <FormField
                  id="message"
                  label={selectedTopic ? `Message · ${selectedTopic}` : "Message"}
                  error={errors.message?.message}
                >
                  <Textarea id="message" rows={5} aria-invalid={!!errors.message} {...form.register("message")} />
                </FormField>
                <Button
                  type="submit"
                  variant="hero"
                  size="xl"
                  className="w-full transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
                  disabled={mutation.isPending}
                >
                  {mutation.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send message
                </Button>
              </form>
            </>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
