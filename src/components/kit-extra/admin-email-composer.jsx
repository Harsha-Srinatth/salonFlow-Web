"use client";

import { ArrowLeft, ArrowRight, Eye, FloppyDisk, PencilSimpleLine, UsersThree, Warning } from "@phosphor-icons/react";
import { useState } from "react";
import { AnimatedStepper, ButtonLoadingMorph, FloatingLabelInput, SlideToConfirm } from "@/components/kit";
import { SlideOver } from "@/admin/components/slide-over";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { value: "FREE", label: "Free" },
  { value: "BASIC", label: "Basic" },
  { value: "PREMIUM", label: "Premium" },
];
const GENDERS = [
  { value: "FEMALE", label: "Women" },
  { value: "MALE", label: "Men" },
  { value: "OTHER", label: "Other" },
];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const STEPS = [
  { id: "write", label: "Write", icon: PencilSimpleLine },
  { id: "audience", label: "Audience", icon: UsersThree },
  { id: "review", label: "Review", icon: Eye },
];
const fieldClass = "h-12 w-full min-w-0 rounded-full bg-card px-4 text-sm font-medium ring-1 ring-inset ring-border outline-none focus-visible:ring-2 focus-visible:ring-portal";
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Toggles({ legend, options, selected, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-caption font-semibold text-ink-neutral">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((item) => item !== option.value) : [...selected, option.value])}
              className={cn("h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors", on ? "bg-portal text-portal-foreground ring-transparent" : "bg-card ring-border hover:bg-muted")}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Describes the chosen filters in one plain sentence. */
export function describeAudience(audience = {}) {
  const parts = [];
  const seg = audience.membershipSegments ?? [];
  const gen = audience.genders ?? [];
  parts.push(seg.length ? `${seg.map((s) => SEGMENTS.find((x) => x.value === s)?.label ?? s).join(", ")} members` : "All members");
  if (gen.length) parts.push(gen.map((g) => GENDERS.find((x) => x.value === g)?.label ?? g).join(", ").toLowerCase());
  if (audience.visitedWithinDays) parts.push(`visited in the last ${audience.visitedWithinDays} days`);
  if (audience.inactiveForDays) parts.push(`away for ${audience.inactiveForDays}+ days`);
  if (audience.birthdayMonth) parts.push(`birthday in ${MONTHS[Number(audience.birthdayMonth) - 1]}`);
  return parts.join(", ");
}

/** An inbox-style mock of the email. Rendered from the form only; never fetched. */
export function AdminEmailPreview({ form, className }) {
  return (
    <div className={cn("surface-well overflow-hidden rounded-card", className)}>
      <div className="border-b border-border/60 px-4 py-3">
        <p className="truncate text-sm font-semibold">{form.subject || "Subject line"}</p>
        <p className="truncate text-caption text-ink-neutral">Sahasra Family Salon{form.preheader ? `, ${form.preheader}` : ""}</p>
      </div>
      <div className="bg-card px-5 py-6">
        <p className="font-display text-[1.375rem] leading-tight tracking-tight">{form.headline || "Your headline"}</p>
        <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink-neutral">{form.body || "Your message appears here."}</p>
        {form.ctaLabel ? (
          <span className="mt-5 inline-flex h-11 items-center rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground">{form.ctaLabel}</span>
        ) : null}
        <p className="mt-6 text-micro text-ink-neutral">Sent because you opted in to offers. Unsubscribe in one tap.</p>
      </div>
    </div>
  );
}

/**
 * Three short steps: write, pick who gets it (with a live count), review the preview and either save a draft
 * or slide to send. Sending is always a deliberate slide; nothing leaves until then.
 */
export function AdminEmailComposer({ open, onOpenChange, form, setForm, offerOptions, audienceSize, busy, blockedReason, onSaveDraft, onSaveAndSend }) {
  const [step, setStep] = useState(0);
  const [offerId, setOfferId] = useState("");
  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const setAudience = (name, value) => setForm((current) => ({ ...current, audience: { ...current.audience, [name]: value } }));
  const missing = [!form.subject.trim() && "a subject", !form.headline.trim() && "a headline", !form.body.trim() && "a message"].filter(Boolean);
  const canNext = step !== 0 || missing.length === 0;
  const count = audienceSize;
  const sendBlock = blockedReason || (count === 0 ? "No one who opted in matches this audience." : count == null ? "Counting the audience…" : "");

  function close(next) {
    onOpenChange(next);
    if (!next) {
      setStep(0);
      setOfferId("");
    }
  }
  function applyOffer(id) {
    setOfferId(id);
    const offer = offerOptions.find((option) => option.id === id);
    if (!offer) return;
    setForm((current) => ({ ...current, name: current.name || offer.headline, subject: current.subject || offer.headline, headline: offer.headline, body: offer.body }));
  }
  const withName = () => setForm((current) => (current.name.trim() ? current : { ...current, name: current.subject.trim().slice(0, 120) }));

  const footer =
    step < 2 ? (
      <div className="flex w-full items-center gap-2">
        {step > 0 ? (
          <ButtonLoadingMorph variant="ghost" icon={ArrowLeft} onClick={() => setStep(step - 1)}>
            Back
          </ButtonLoadingMorph>
        ) : null}
        <div className="min-w-0 flex-1 text-right text-caption text-ink-neutral" aria-live="polite">
          {step === 0 && missing.length ? `Add ${missing.join(", ")}` : step === 1 ? (count == null ? "Counting…" : `${plural(count, "customer")} will get it`) : ""}
        </div>
        <ButtonLoadingMorph
          disabled={!canNext}
          onClick={() => {
            if (step === 0) withName();
            setStep(step + 1);
          }}
        >
          Next <ArrowRight className="size-4" weight="bold" aria-hidden />
        </ButtonLoadingMorph>
      </div>
    ) : (
      <div className="w-full space-y-2">
        {sendBlock ? (
          <p className="flex items-start gap-2 text-caption text-ink-warning">
            <Warning className="mt-0.5 size-4 shrink-0" aria-hidden /> {sendBlock}
          </p>
        ) : null}
        <SlideToConfirm
          tone="primary"
          disabled={busy || Boolean(sendBlock)}
          label={count ? `Slide to send to ${plural(count, "customer")}` : "Slide to send"}
          confirmedLabel="Queued"
          resetAfter={null}
          onConfirm={async () => {
            const ok = await onSaveAndSend();
            if (!ok) throw new Error("not sent");
            close(false);
          }}
        />
        <div className="flex gap-2">
          <ButtonLoadingMorph variant="ghost" icon={ArrowLeft} onClick={() => setStep(1)}>
            Back
          </ButtonLoadingMorph>
          <ButtonLoadingMorph
            variant="outline"
            icon={FloppyDisk}
            fullWidth
            state={busy ? "loading" : "idle"}
            loadingLabel="Saving…"
            onClick={async () => {
              const ok = await onSaveDraft();
              if (ok) close(false);
            }}
          >
            Save as draft
          </ButtonLoadingMorph>
        </div>
      </div>
    );

  return (
    <SlideOver open={open} onOpenChange={close} title="New campaign" description="Nothing is sent until you slide to send." icon={PencilSimpleLine} footer={footer}>
      <AnimatedStepper steps={STEPS} current={step} onStepClick={(i) => (i < step || canNext ? setStep(i) : undefined)} className="mb-5" />

      {step === 0 ? (
        <div className="space-y-4">
          {offerOptions.length ? (
            <label className="block">
              <span className="mb-2 block text-caption font-semibold text-ink-neutral">Start from a live offer</span>
              <select value={offerId} onChange={(event) => applyOffer(event.target.value)} className={fieldClass}>
                <option value="">Write my own</option>
                {offerOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <FloatingLabelInput label="Subject line" maxLength={150} value={form.subject} onChange={setField("subject")} hint="Plain and honest. No capitals or exclamation marks." />
          <FloatingLabelInput label="Preview text (optional)" maxLength={150} value={form.preheader} onChange={setField("preheader")} hint="The grey line inboxes show after the subject." />
          <FloatingLabelInput label="Headline" maxLength={150} value={form.headline} onChange={setField("headline")} />
          <label className="block">
            <span className="mb-2 flex justify-between text-caption font-semibold text-ink-neutral">
              Message <span className="tabular-nums">{form.body.length}/5000</span>
            </span>
            <textarea rows={6} maxLength={5000} value={form.body} onChange={setField("body")} className="w-full rounded-control bg-card p-3 text-sm ring-1 ring-inset ring-border outline-none focus-visible:ring-2 focus-visible:ring-portal" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <FloatingLabelInput label="Button text" maxLength={40} value={form.ctaLabel} onChange={setField("ctaLabel")} />
            <FloatingLabelInput label="Button link" maxLength={200} value={form.ctaPath} onChange={setField("ctaPath")} />
          </div>
          <FloatingLabelInput label="Internal name (only you see it)" maxLength={120} value={form.name} onChange={setField("name")} />
        </div>
      ) : step === 1 ? (
        <div className="space-y-4">
          <div className="surface-well flex items-center gap-3 rounded-card p-4" aria-live="polite">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-portal/12 text-ink-primary">
              <UsersThree className="size-5" weight="duotone" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-num text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums">{count == null ? "…" : count}</p>
              <p className="mt-1 text-caption text-ink-neutral">customers who opted in match, {describeAudience(form.audience).toLowerCase()}</p>
            </div>
          </div>
          <Toggles legend="Membership (all if none chosen)" options={SEGMENTS} selected={form.audience.membershipSegments} onChange={(value) => setAudience("membershipSegments", value)} />
          <Toggles legend="Gender (all if none chosen)" options={GENDERS} selected={form.audience.genders} onChange={(value) => setAudience("genders", value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <FloatingLabelInput label="Visited within (days)" inputMode="numeric" value={form.audience.visitedWithinDays} onChange={(event) => setAudience("visitedWithinDays", event.target.value.replace(/\D/g, ""))} />
            <FloatingLabelInput label="Not visited for (days)" inputMode="numeric" value={form.audience.inactiveForDays} onChange={(event) => setAudience("inactiveForDays", event.target.value.replace(/\D/g, ""))} />
          </div>
          <label className="block">
            <span className="mb-2 block text-caption font-semibold text-ink-neutral">Birthday month</span>
            <select value={form.audience.birthdayMonth} onChange={(event) => setAudience("birthdayMonth", event.target.value)} className={fieldClass}>
              <option value="">Any</option>
              {MONTHS.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <div className="space-y-4">
          <AdminEmailPreview form={form} />
          <dl className="surface-well divide-y divide-border/60 rounded-card text-sm">
            {[
              ["Goes to", count == null ? "Counting…" : plural(count, "customer")],
              ["Audience", describeAudience(form.audience)],
              ["Button opens", form.ctaPath || "None"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-3">
                <dt className="shrink-0 text-ink-neutral">{label}</dt>
                <dd className="min-w-0 text-right font-semibold break-words tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-caption text-ink-neutral">Tip: save as a draft first and use “Send me a test” from the list to see it in a real inbox.</p>
        </div>
      )}
    </SlideOver>
  );
}
