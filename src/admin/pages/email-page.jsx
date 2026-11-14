"use client";

import { Warning as AlertTriangle, Prohibit as Ban, EnvelopeSimple as Mail, EnvelopeOpen as MailCheck, EnvelopeSimple as MailX, Plus, PaperPlaneTilt as Send, UsersThree as Users, XCircle } from "@phosphor-icons/react";
import { CheckCircle2, TestTube2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ButtonLoadingMorph, ConfirmSheet, ErrorState, FloatingLabelInput, StatCard } from "@/components/kit";
import { SkeletonList } from "@/components/motion";
import { EmptyState } from "@/admin/components/empty-state";
import { SlideOver } from "@/admin/components/slide-over";
import { ToneChip } from "@/admin/components/tone-chip";
import { dateOf } from "@/admin/lib/safe-format";
import { apiJson } from "@/lib/api-json";
import { notify } from "@/lib/notify";
import { AdminLayout } from "../portal/admin-layout";

const request = (path, options = {}) => apiJson(`/api/admin${path}`, { auth: true, ...options });

const SEGMENTS = ["FREE", "BASIC", "PREMIUM"];
const GENDERS = [
  { value: "FEMALE", label: "Women" },
  { value: "MALE", label: "Men" },
  { value: "OTHER", label: "Other" },
];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EMPTY_FORM = {
  name: "",
  subject: "",
  preheader: "",
  headline: "",
  body: "",
  ctaLabel: "See offers",
  ctaPath: "/user-dashboard/offers",
  audience: { membershipSegments: [], genders: [], visitedWithinDays: "", inactiveForDays: "", birthdayMonth: "" },
};
const STATUS_TONE = { DRAFT: "neutral", SENDING: "primary", CANCELLED: "destructive" };
const percent = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%");

function Toggles({ legend, options, selected, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-caption font-semibold text-ink-neutral">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const value = option.value ?? option;
          const on = selected.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((item) => item !== value) : [...selected, value])}
              className={`h-11 rounded-control px-4 text-sm font-semibold ring-1 ring-inset transition-colors ${on ? "bg-portal text-portal-foreground ring-transparent" : "bg-card ring-border hover:bg-muted"}`}
            >
              {option.label ?? value}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const fieldClass = "h-12 w-full min-w-0 rounded-control bg-card px-3 text-sm font-medium ring-1 ring-inset ring-border outline-none focus-visible:ring-2 focus-visible:ring-portal";

/** Numbers come from the database; SES's own view is shown as it stands, including the sandbox. */
function HealthPanel({ overview }) {
  const { last30Days: stats, ses, flags, suppressions } = overview;
  const bounceRate = stats.sent ? stats.bounced / stats.sent : 0;
  const complaintRate = stats.sent ? stats.complained / stats.sent : 0;
  const notes = [];
  if (!flags.sendingEnabled) notes.push("Email sending is switched off on the server.");
  if (ses.available && !ses.productionAccess) notes.push("Amazon SES is in its sandbox: only verified addresses can receive mail until AWS approves production access.");
  if (flags.restrictedToAllowlist) notes.push("Sending is limited to the test recipient list on the server.");
  if (!flags.marketingEnabled) notes.push("Promotional email is switched off on the server, so campaigns can be drafted but not sent.");
  if (bounceRate > 0.05) notes.push("Bounces are above 5%. AWS reviews accounts near 5% and can pause sending at 10%.");
  if (complaintRate > 0.001) notes.push("Complaints are above 0.1%. AWS reviews accounts near that level.");
  return (
    <>
      <div className="stat-strip grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Send} label="Sent (30 days)" value={stats.sent} tone="primary" />
        <StatCard icon={MailCheck} label="Delivered" value={stats.delivered} tone="success" />
        <StatCard icon={MailX} label={`Bounced · ${percent(stats.bounced, stats.sent)}`} value={stats.bounced} tone="warning" />
        <StatCard icon={Ban} label={`Complaints · ${percent(stats.complained, stats.sent)}`} value={stats.complained} tone="destructive" />
      </div>
      <section className="rounded-card bg-card p-4 ring-1 ring-inset ring-border/60 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-ink-neutral">
          <span>
            Opted in to offers: <strong className="text-foreground">{overview.marketingConsents}</strong>
          </span>
          <span>
            Suppressed: <strong className="text-foreground">{(suppressions.BOUNCE ?? 0) + (suppressions.COMPLAINT ?? 0) + (suppressions.MANUAL ?? 0)}</strong>
          </span>
          {ses.available ? (
            <span>
              SES used today: <strong className="text-foreground">{ses.sentLast24Hours} of {ses.max24HourSend}</strong>
            </span>
          ) : null}
        </div>
        {notes.length ? (
          <ul className="mt-3 space-y-1.5">
            {notes.map((note) => (
              <li key={note} className="flex items-start gap-2 text-ink-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {note}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 flex items-center gap-2 text-ink-success">
            <CheckCircle2 className="size-4" aria-hidden /> Sending looks healthy.
          </p>
        )}
      </section>
    </>
  );
}

function CampaignCard({ campaign, onTest, onSend, onCancel, busy }) {
  const stats = campaign.stats ?? {};
  const active = campaign.status === "SENDING" && Number(stats.queued ?? 0) > 0;
  return (
    <article className="rounded-card bg-card p-4 ring-1 ring-inset ring-border/60">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{campaign.name}</h3>
          <p className="truncate text-caption text-ink-neutral">{campaign.subject}</p>
        </div>
        <ToneChip tone={STATUS_TONE[campaign.status] ?? "neutral"} size="sm">
          {campaign.status === "SENDING" ? (active ? "Sending" : "Sent") : campaign.status === "DRAFT" ? "Draft" : "Cancelled"}
        </ToneChip>
      </div>
      {campaign.status !== "DRAFT" ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-caption sm:grid-cols-6">
          {[
            ["Audience", campaign.recipientCount],
            ["Sent", stats.sent ?? 0],
            ["Delivered", stats.delivered ?? 0],
            ["Opened", stats.opened ?? 0],
            ["Clicked", stats.clicked ?? 0],
            ["Bounced", stats.bounced ?? 0],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-ink-neutral">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-caption text-ink-neutral">Created {dateOf(campaign.createdAt)}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {campaign.status === "DRAFT" ? (
          <>
            <ButtonLoadingMorph size="sm" variant="outline" icon={TestTube2} onClick={() => onTest(campaign)} disabled={busy}>
              Send me a test
            </ButtonLoadingMorph>
            <ButtonLoadingMorph size="sm" icon={Send} onClick={() => onSend(campaign)} disabled={busy}>
              Send to audience
            </ButtonLoadingMorph>
          </>
        ) : null}
        {campaign.status === "DRAFT" || active ? (
          <ButtonLoadingMorph size="sm" variant="ghost" icon={XCircle} onClick={() => onCancel(campaign)} disabled={busy}>
            Cancel
          </ButtonLoadingMorph>
        ) : null}
      </div>
    </article>
  );
}

export default function AdminEmailPage() {
  const [overview, setOverview] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [offerOptions, setOfferOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [audienceSize, setAudienceSize] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const [nextOverview, list, offers] = await Promise.all([request("/email/overview"), request("/email/campaigns"), request("/offers/center").catch(() => null)]);
      setOverview(nextOverview);
      setCampaigns(list.campaigns);
      const options = [];
      if (offers?.globalDiscount?.isActiveNow) {
        options.push({ id: "global", label: `${offers.globalDiscount.discountPercent}% off everything`, headline: `${offers.globalDiscount.discountPercent}% off at Sahasra`, body: `For a limited period, enjoy ${offers.globalDiscount.discountPercent}% off our services.` });
      }
      for (const combo of offers?.combos ?? []) {
        if (combo.isActiveNow) options.push({ id: combo.id, label: `Combo: ${combo.name}`, headline: combo.name, body: `${combo.description ? `${combo.description}\n\n` : ""}Available now at ₹${combo.offerPrice.toLocaleString("en-IN")}.` });
      }
      setOfferOptions(options);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load email data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!composing) return undefined;
    const timer = window.setTimeout(() => {
      request("/email/campaigns/audience", { method: "POST", body: { audience: form.audience } })
        .then((result) => setAudienceSize(result.recipients))
        .catch(() => setAudienceSize(null));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [composing, form.audience]);

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const setAudience = (name, value) => setForm((current) => ({ ...current, audience: { ...current.audience, [name]: value } }));

  function applyOffer(id) {
    const offer = offerOptions.find((option) => option.id === id);
    if (!offer) return;
    setForm((current) => ({ ...current, name: current.name || offer.headline, subject: current.subject || offer.headline, headline: offer.headline, body: offer.body }));
  }

  async function run(action, success) {
    setBusy(true);
    try {
      const result = await action();
      notify.success(typeof success === "function" ? success(result) : success);
      await load();
      return true;
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "That didn't work");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const saved = await run(() => request("/email/campaigns", { method: "POST", body: form }), "Draft saved");
    if (saved) {
      setComposing(false);
      setForm(EMPTY_FORM);
    }
  }

  return (
    <AdminLayout
      pageTitle="Email"
      description="Promotional campaigns and delivery health"
      actions={
        <ButtonLoadingMorph size="sm" icon={Plus} onClick={() => setComposing(true)}>
          New campaign
        </ButtonLoadingMorph>
      }
    >
      <div className="space-y-4">
        {loadError ? <ErrorState title="Couldn't load email data" description={loadError} onRetry={load} /> : null}
        {loading ? <SkeletonList rows={3} /> : null}
        {overview ? <HealthPanel overview={overview} /> : null}

        {!loading && !loadError ? (
          campaigns.length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {campaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  busy={busy}
                  onTest={() => run(() => request(`/email/campaigns/${campaign.id}/test`, { method: "POST" }), (result) => `Test queued for ${result.sentTo}`)}
                  onSend={setConfirming}
                  onCancel={(item) => run(() => request(`/email/campaigns/${item.id}/cancel`, { method: "POST" }), "Campaign cancelled")}
                />
              ))}
            </div>
          ) : (
            <EmptyState icon={Mail} title="No campaigns yet" description="Write one when you have something worth telling customers. It only reaches people who opted in." />
          )
        ) : null}
      </div>

      <SlideOver
        open={composing}
        onOpenChange={setComposing}
        title="New campaign"
        description="Saved as a draft. Nothing is sent until you press send."
        icon={Mail}
        footer={
          <ButtonLoadingMorph type="submit" form="campaign-form" state={busy ? "loading" : "idle"} fullWidth loadingLabel="Saving…">
            Save draft
          </ButtonLoadingMorph>
        }
      >
        <form id="campaign-form" onSubmit={handleCreate} className="space-y-4">
          {offerOptions.length ? (
            <label className="block">
              <span className="mb-2 block text-caption font-semibold text-ink-neutral">Start from a live offer</span>
              <select defaultValue="" onChange={(event) => applyOffer(event.target.value)} className={fieldClass}>
                <option value="">Write my own</option>
                {offerOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <FloatingLabelInput label="Internal name" maxLength={120} value={form.name} onChange={setField("name")} />
          <FloatingLabelInput label="Subject line" maxLength={150} value={form.subject} onChange={setField("subject")} hint="Plain and honest. No capitals or exclamation marks." />
          <FloatingLabelInput label="Preview text (optional)" maxLength={150} value={form.preheader} onChange={setField("preheader")} />
          <FloatingLabelInput label="Headline" maxLength={150} value={form.headline} onChange={setField("headline")} />
          <label className="block">
            <span className="mb-2 block text-caption font-semibold text-ink-neutral">Message</span>
            <textarea
              rows={6}
              maxLength={5000}
              value={form.body}
              onChange={setField("body")}
              className="w-full rounded-control bg-card p-3 text-sm ring-1 ring-inset ring-border outline-none focus-visible:ring-2 focus-visible:ring-portal"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <FloatingLabelInput label="Button text" maxLength={40} value={form.ctaLabel} onChange={setField("ctaLabel")} />
            <FloatingLabelInput label="Button link" maxLength={200} value={form.ctaPath} onChange={setField("ctaPath")} />
          </div>

          <div className="space-y-3 rounded-2xl bg-muted/50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4" aria-hidden /> Who receives it
            </p>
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
            <p className="text-sm" aria-live="polite">
              {audienceSize === null ? "Counting…" : `${audienceSize} customer${audienceSize === 1 ? "" : "s"} who opted in match.`}
            </p>
          </div>
        </form>
      </SlideOver>

      <ConfirmSheet
        open={Boolean(confirming)}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="Send this campaign?"
        description={confirming ? `“${confirming.subject}” will go to everyone in its audience who opted in. This can't be recalled once sent.` : ""}
        confirmLabel="Send"
        onConfirm={async () => {
          const item = confirming;
          setConfirming(null);
          await run(() => request(`/email/campaigns/${item.id}/send`, { method: "POST" }), (result) => `Queued for ${result.recipients} customer${result.recipients === 1 ? "" : "s"}`);
        }}
      />
    </AdminLayout>
  );
}
