"use client";

import { Warning as AlertTriangle, Prohibit as Ban, CheckCircle, EnvelopeSimple as Mail, EnvelopeOpen as MailCheck, EnvelopeSimple as MailX, Plus, PaperPlaneTilt as Send, TestTube, XCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { ButtonLoadingMorph, ConfirmSheet, ErrorState, ResponsiveModal, SlideToConfirm, StatCard } from "@/components/kit";
import { SkeletonList } from "@/components/motion";
import { AdminEmailComposer, AdminEmailPreview, describeAudience } from "@/components/kit-extra/admin-email-composer";
import { EmptyState } from "@/admin/components/empty-state";
import { ToneChip } from "@/admin/components/tone-chip";
import { dateOf } from "@/admin/lib/safe-format";
import { apiJson } from "@/lib/api-json";
import { notify } from "@/lib/notify";
import { AdminLayout } from "../portal/admin-layout";

const request = (path, options = {}) => apiJson(`/api/admin${path}`, { auth: true, ...options });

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
const percent = (part, whole) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Server flags that stop a campaign from going out; drafts can still be written. */
function sendBlockedReason(overview) {
  if (!overview) return "";
  if (!overview.flags?.sendingEnabled) return "Email sending is switched off on the server.";
  if (!overview.flags?.marketingEnabled) return "Promotional email is switched off on the server. You can save a draft.";
  return "";
}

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
        <StatCard icon={MailX} label={`Bounced, ${percent(stats.bounced, stats.sent)}`} value={stats.bounced} tone="warning" />
        <StatCard icon={Ban} label={`Complaints, ${percent(stats.complained, stats.sent)}`} value={stats.complained} tone="destructive" />
      </div>
      <section className="surface-card rounded-card p-4 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-ink-neutral">
          <span>
            Opted in to offers: <strong className="text-foreground tabular-nums">{overview.marketingConsents}</strong>
          </span>
          <span>
            Suppressed: <strong className="text-foreground tabular-nums">{(suppressions.BOUNCE ?? 0) + (suppressions.COMPLAINT ?? 0) + (suppressions.MANUAL ?? 0)}</strong>
          </span>
          {ses.available ? (
            <span>
              SES used today:{" "}
              <strong className="text-foreground tabular-nums">
                {ses.sentLast24Hours} of {ses.max24HourSend}
              </strong>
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
            <CheckCircle className="size-4" aria-hidden /> Sending looks healthy.
          </p>
        )}
      </section>
    </>
  );
}

function campaignState(campaign) {
  const stats = campaign.stats ?? {};
  if (campaign.status === "DRAFT") return { label: "Draft", tone: "neutral" };
  if (campaign.status === "CANCELLED") return { label: "Cancelled", tone: "destructive" };
  if (Number(stats.queued ?? 0) > 0) return { label: "Sending", tone: "primary", active: true };
  if (Number(stats.failed ?? 0) > 0) return { label: "Sent with errors", tone: "warning" };
  return { label: "Sent", tone: "success" };
}

function CampaignCard({ campaign, onTest, onSend, onCancel, busy }) {
  const stats = campaign.stats ?? {};
  const state = campaignState(campaign);
  const total = Number(campaign.recipientCount ?? 0);
  const done = Number(stats.sent ?? 0) + Number(stats.failed ?? 0) + Number(stats.skipped ?? 0);
  const progress = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const sent = Number(stats.sent ?? 0);
  return (
    <article className="surface-card rounded-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-[1.0625rem] tracking-tight">{campaign.name || campaign.subject}</h3>
          <p className="truncate text-caption text-ink-neutral">{campaign.subject}</p>
        </div>
        <ToneChip tone={state.tone} size="sm">
          {state.label}
        </ToneChip>
      </div>

      {campaign.status === "DRAFT" ? (
        <p className="mt-2 text-caption text-ink-neutral">
          Created {dateOf(campaign.createdAt)}, for {describeAudience(campaign.audience ?? {}).toLowerCase()}
        </p>
      ) : (
        <>
          <p className="mt-2 text-caption text-ink-neutral">
            {campaign.startedAt ? `Started ${dateOf(campaign.startedAt)}` : `Created ${dateOf(campaign.createdAt)}`}, to <span className="tabular-nums">{plural(total, "customer")}</span>
          </p>
          {state.active ? (
            <div className="mt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Sending progress">
                <div className="h-full rounded-full bg-portal transition-[width] duration-500" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-micro text-ink-neutral tabular-nums">
                {done} of {total} processed
              </p>
            </div>
          ) : null}
          <dl className="surface-well mt-3 grid grid-cols-3 divide-x divide-border/60 rounded-2xl text-center sm:grid-cols-5">
            {[
              ["Delivered", stats.delivered ?? 0, percent(stats.delivered ?? 0, sent)],
              ["Opened", stats.opened ?? 0, percent(stats.opened ?? 0, sent)],
              ["Clicked", stats.clicked ?? 0, percent(stats.clicked ?? 0, sent)],
              ["Bounced", stats.bounced ?? 0, null],
              ["Failed", stats.failed ?? 0, null],
            ].map(([label, value, rate], i) => (
              <div key={label} className={i > 2 ? "max-sm:hidden px-2 py-2.5" : "px-2 py-2.5"}>
                <dd className="text-sm font-semibold tabular-nums">{value}</dd>
                <dt className="text-micro text-ink-neutral">
                  {label}
                  {rate ? <span className="tabular-nums">, {rate}</span> : null}
                </dt>
              </div>
            ))}
          </dl>
        </>
      )}

      {campaign.status === "DRAFT" || state.active ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {campaign.status === "DRAFT" ? (
            <>
              <ButtonLoadingMorph size="sm" icon={Send} onClick={() => onSend(campaign)} disabled={busy}>
                Review and send
              </ButtonLoadingMorph>
              <ButtonLoadingMorph size="sm" variant="outline" icon={TestTube} onClick={() => onTest(campaign)} disabled={busy}>
                Send me a test
              </ButtonLoadingMorph>
            </>
          ) : null}
          <ButtonLoadingMorph size="sm" variant="ghost" icon={XCircle} onClick={() => onCancel(campaign)} disabled={busy}>
            {state.active ? "Stop sending" : "Discard"}
          </ButtonLoadingMorph>
        </div>
      ) : null}
    </article>
  );
}

function Section({ title, count, children }) {
  return (
    <section className="space-y-3">
      <h2 className="section-title">
        {title} <span className="text-ink-neutral tabular-nums">{count}</span>
      </h2>
      {children}
    </section>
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
  const [confirmCount, setConfirmCount] = useState(null);
  const [cancelling, setCancelling] = useState(null);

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

  // Live audience count while composing.
  useEffect(() => {
    if (!composing) return undefined;
    setAudienceSize(null);
    const timer = window.setTimeout(() => {
      request("/email/campaigns/audience", { method: "POST", body: { audience: form.audience } })
        .then((result) => setAudienceSize(result.recipients))
        .catch(() => setAudienceSize(null));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [composing, form.audience]);

  // Fresh count for a saved draft before it is sent.
  useEffect(() => {
    if (!confirming) return;
    setConfirmCount(null);
    request("/email/campaigns/audience", { method: "POST", body: { audience: confirming.audience ?? {} } })
      .then((result) => setConfirmCount(result.recipients))
      .catch(() => setConfirmCount(undefined));
  }, [confirming]);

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

  const sendById = (id) => request(`/email/campaigns/${id}/send`, { method: "POST" });
  const queuedMessage = (result) => `Queued for ${plural(result.recipients, "customer")}`;

  async function saveDraft() {
    const ok = await run(() => request("/email/campaigns", { method: "POST", body: form }), "Draft saved");
    if (ok) setForm(EMPTY_FORM);
    return ok;
  }

  async function saveAndSend() {
    setBusy(true);
    let created = null;
    try {
      created = (await request("/email/campaigns", { method: "POST", body: form })).campaign;
      const result = await sendById(created.id);
      notify.success(queuedMessage(result));
      setForm(EMPTY_FORM);
      await load();
      return true;
    } catch (error) {
      notify.error(error instanceof Error ? error.message : "That didn't work", created ? { description: "Saved as a draft instead." } : undefined);
      if (created) {
        setForm(EMPTY_FORM);
        await load();
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  const blockedReason = sendBlockedReason(overview);
  const drafts = campaigns.filter((c) => c.status === "DRAFT");
  const past = campaigns.filter((c) => c.status !== "DRAFT");
  const cardProps = {
    busy,
    onTest: (campaign) => run(() => request(`/email/campaigns/${campaign.id}/test`, { method: "POST" }), (result) => `Test queued for ${result.sentTo}`),
    onSend: setConfirming,
    onCancel: setCancelling,
  };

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
      <div className="space-y-6">
        {loadError ? <ErrorState title="Couldn't load email data" description={loadError} onRetry={load} /> : null}
        {loading ? <SkeletonList rows={3} /> : null}
        {overview ? (
          <div className="space-y-4">
            <HealthPanel overview={overview} />
          </div>
        ) : null}

        {!loading && !loadError ? (
          campaigns.length ? (
            <>
              {drafts.length ? (
                <Section title="Drafts" count={drafts.length}>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {drafts.map((campaign) => (
                      <CampaignCard key={campaign.id} campaign={campaign} {...cardProps} />
                    ))}
                  </div>
                </Section>
              ) : null}
              {past.length ? (
                <Section title="Past sends" count={past.length}>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {past.map((campaign) => (
                      <CampaignCard key={campaign.id} campaign={campaign} {...cardProps} />
                    ))}
                  </div>
                </Section>
              ) : null}
            </>
          ) : (
            <EmptyState icon={Mail} title="No campaigns yet" description="Write one when you have something worth telling customers. It only reaches people who opted in." />
          )
        ) : null}
      </div>

      <AdminEmailComposer
        open={composing}
        onOpenChange={setComposing}
        form={form}
        setForm={setForm}
        offerOptions={offerOptions}
        audienceSize={audienceSize}
        busy={busy}
        blockedReason={blockedReason}
        onSaveDraft={saveDraft}
        onSaveAndSend={saveAndSend}
      />

      <ResponsiveModal
        open={Boolean(confirming)}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="Send this campaign?"
        description="It goes to everyone in its audience who opted in. It can't be recalled once sent."
        icon={Send}
        size="md"
        footer={
          <div className="w-full space-y-2">
            {blockedReason || confirmCount === 0 ? (
              <p className="flex items-start gap-2 text-caption text-ink-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {blockedReason || "No one who opted in matches this audience."}
              </p>
            ) : null}
            <SlideToConfirm
              tone="primary"
              disabled={busy || Boolean(blockedReason) || confirmCount === 0 || confirmCount === null}
              label={confirmCount ? `Slide to send to ${plural(confirmCount, "customer")}` : confirmCount === null ? "Counting the audience…" : "Slide to send"}
              confirmedLabel="Queued"
              resetAfter={null}
              onConfirm={async () => {
                const item = confirming;
                const ok = await run(() => sendById(item.id), queuedMessage);
                if (!ok) throw new Error("not sent");
                setTimeout(() => setConfirming(null), 600);
              }}
            />
            <button type="button" onClick={() => setConfirming(null)} className="h-11 w-full rounded-full text-sm font-semibold text-ink-neutral hover:bg-muted">
              Not now
            </button>
          </div>
        }
      >
        {confirming ? (
          <div className="space-y-3">
            <AdminEmailPreview form={{ ...EMPTY_FORM, ...confirming, preheader: confirming.preheader ?? "", ctaLabel: confirming.ctaLabel ?? "" }} />
            <p className="text-caption text-ink-neutral">For {describeAudience(confirming.audience ?? {}).toLowerCase()}.</p>
          </div>
        ) : null}
      </ResponsiveModal>

      <ConfirmSheet
        open={Boolean(cancelling)}
        onOpenChange={(open) => !open && setCancelling(null)}
        kind="destructive"
        icon={XCircle}
        title={cancelling?.status === "DRAFT" ? "Discard this draft?" : "Stop sending?"}
        description={cancelling?.status === "DRAFT" ? `“${cancelling?.subject ?? ""}” won't be sent.` : "Emails already sent stay sent. The rest of the queue is cancelled."}
        confirmLabel={cancelling?.status === "DRAFT" ? "Slide to discard" : "Slide to stop"}
        onConfirm={async () => {
          const item = cancelling;
          await run(() => request(`/email/campaigns/${item.id}/cancel`, { method: "POST" }), item.status === "DRAFT" ? "Draft discarded" : "Sending stopped");
        }}
      />
    </AdminLayout>
  );
}
