"use client";
import { CheckCircle, ArrowSquareOut as ExternalLink, FileText, ArrowCounterClockwise as RotateCcw, FloppyDisk as Save, ShieldCheck, Warning } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { spring } from "@/components/motion";
import { ButtonLoadingMorph, ErrorState, FloatingLabelInput, useAsyncAction } from "@/components/kit";
import { SkeletonText } from "@/components/motion";
import { useConfirm } from "@/admin/components/confirm-dialog";
import { apiJson } from "@/lib/api-json";
import { formatLegalDate, LEGAL_PAGES } from "@/lib/legal";
import { notify as toast } from "@/lib/notify";
import { cn } from "@/lib/utils";

const MAX_BODY = 40_000;
const TABS = [
  { slug: "privacy", label: "Privacy Policy", icon: ShieldCheck },
  { slug: "terms", label: "Terms & Conditions", icon: FileText },
];

const draftOf = (doc) => ({ body: doc.body, effectiveDate: doc.effectiveDate });
const isChanged = (doc, draft) => Boolean(doc && draft && (draft.body !== doc.body || draft.effectiveDate !== doc.effectiveDate));
const shortName = (slug) => (slug === "privacy" ? "Privacy" : "Terms");
const savedAt = (iso) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

/** Plain-language problems that would stop a save; empty when the draft is fine. */
function problemsOf(draft) {
  const out = [];
  if (!draft?.effectiveDate) out.push("Add an effective date");
  if (!draft?.body?.trim()) out.push("The text can't be empty");
  return out;
}

/**
 * Edits the salon's own Privacy Policy and Terms & Conditions (shown at /privacy and /terms).
 * Saved separately from the business profile; "Restore built-in" drops the edited version. Lives
 * inside the Settings form, so every button here is type="button".
 * The Settings page owns the one unsaved-changes guard: `onDirtyChange(titles)` reports which pages
 * have edits, and `saveRef.current()` (Ctrl/Cmd+S) saves them.
 */
export function LegalDocumentsEditor({ onDirtyChange, saveRef }) {
  const [docs, setDocs] = useState({});
  const [drafts, setDrafts] = useState({});
  const [tab, setTab] = useState("privacy");
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState(null);
  const saveAction = useAsyncAction({ successMs: 900 });
  const { ask, confirmSheet } = useConfirm();

  const apply = useCallback((list) => {
    const bySlug = Object.fromEntries(list.map((doc) => [doc.slug, doc]));
    setDocs((current) => ({ ...current, ...bySlug }));
    setDrafts((current) => ({ ...current, ...Object.fromEntries(list.map((doc) => [doc.slug, draftOf(doc)])) }));
  }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const data = await apiJson("/api/admin/legal", { auth: true });
      apply(data.documents ?? []);
      setStatus("ready");
    } catch (error) {
      setLoadError(error.message);
      setStatus("error");
    }
  }, [apply]);

  useEffect(() => {
    void load();
  }, [load]);

  // Hooks stay above the early returns below.
  const changedSlugs = useMemo(() => TABS.map((t) => t.slug).filter((slug) => isChanged(docs[slug], drafts[slug])), [docs, drafts]);
  const anyDirty = changedSlugs.length > 0;
  const saving = saveAction.state === "loading";
  const changedKey = changedSlugs.join(",");
  useEffect(() => {
    onDirtyChange?.(changedKey ? changedKey.split(",").map((slug) => LEGAL_PAGES[slug].title) : []);
  }, [changedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Unmounting drops the edits with it, so stop reporting them.
  useEffect(() => () => onDirtyChange?.([]), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (saveRef) saveRef.current = null;

  if (status === "loading") return <SkeletonText lines={6} />;
  if (status === "error") return <ErrorState compact title="Couldn't load the legal pages" description={loadError} onRetry={load} />;

  const doc = docs[tab];
  const draft = drafts[tab] ?? { body: "", effectiveDate: "" };
  const dirty = isChanged(doc, draft);
  const blocked = changedSlugs.some((slug) => problemsOf(drafts[slug]).length);
  const setDraft = (field) => (value) => setDrafts((current) => ({ ...current, [tab]: { ...current[tab], [field]: value } }));

  /** Saves every page with changes (one request each), so nothing is left behind on the other tab. */
  async function save() {
    const bad = changedSlugs.find((slug) => problemsOf(drafts[slug]).length);
    if (bad) {
      setTab(bad);
      const message = problemsOf(drafts[bad])[0];
      toast.error(`${LEGAL_PAGES[bad].title}: ${message}`);
      throw new Error(message);
    }
    for (const slug of changedSlugs) {
      try {
        const data = await apiJson(`/api/admin/legal/${slug}`, { method: "PUT", auth: true, body: drafts[slug] });
        apply([data.document]);
      } catch (error) {
        setTab(slug);
        toast.error(`${LEGAL_PAGES[slug].title} not saved`, { description: error.message });
        throw error;
      }
    }
    toast.success(changedSlugs.length > 1 ? "Legal pages saved" : `${LEGAL_PAGES[changedSlugs[0]].title} saved`, { description: changedSlugs.map((slug) => LEGAL_PAGES[slug].path).join(", ") });
  }

  if (saveRef) {
    saveRef.current = () => {
      if (anyDirty && !saving) void saveAction.run(save);
    };
  }

  function discard() {
    setDrafts((current) => ({ ...current, ...Object.fromEntries(changedSlugs.map((slug) => [slug, draftOf(docs[slug])])) }));
  }

  function restore() {
    ask({
      kind: "destructive",
      icon: RotateCcw,
      title: `Restore the built-in ${LEGAL_PAGES[tab].title}?`,
      description: "Your edited version is removed and the built-in text is shown again.",
      confirmLabel: "Slide to restore",
      cancelLabel: "Keep my version",
      action: async () => {
        try {
          const data = await apiJson(`/api/admin/legal/${tab}`, { method: "DELETE", auth: true });
          apply([data.document]);
          toast.success("Built-in text restored");
        } catch (error) {
          toast.error(error.message);
          throw error;
        }
      },
    });
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Legal page" className="flex flex-wrap gap-2">
        {TABS.map(({ slug, label, icon: Icon }) => {
          const changed = changedSlugs.includes(slug);
          return (
            <button
              key={slug}
              type="button"
              role="tab"
              aria-selected={tab === slug}
              onClick={() => setTab(slug)}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors",
                tab === slug ? "bg-portal text-portal-foreground shadow-glow" : "bg-muted text-foreground hover:bg-muted/70"
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
              {changed ? <span className="size-2 rounded-full bg-warning" aria-hidden /> : null}
              {changed ? <span className="sr-only">, unsaved changes</span> : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={LEGAL_PAGES[tab].title} className="space-y-3">
        <p role="status" className={cn("flex items-center gap-2 text-caption", dirty ? "text-ink-warning" : "text-ink-neutral")}>
          {dirty ? <Warning className="size-4 shrink-0" aria-hidden /> : <CheckCircle className="size-4 shrink-0 text-ink-success" aria-hidden />}
          {dirty
            ? "Unsaved changes, customers still see the saved version"
            : doc?.isDefault
              ? "Saved, showing the built-in text"
              : `Saved${doc?.updatedAt ? ` ${savedAt(doc.updatedAt)}` : ""}, your edited version is live`}
        </p>
        <p className="text-caption text-ink-neutral">
          Start sections with <code className="rounded bg-muted px-1">## </code>, sub-headings with <code className="rounded bg-muted px-1">### </code> and bullets with <code className="rounded bg-muted px-1">- </code>.
        </p>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-start">
          <FloatingLabelInput
            id={`legal-${tab}-date`}
            type="date"
            label="Effective date"
            value={draft.effectiveDate}
            hint={draft.effectiveDate ? formatLegalDate(draft.effectiveDate) : undefined}
            error={dirty && !draft.effectiveDate ? "Add an effective date" : undefined}
            onChange={(e) => setDraft("effectiveDate")(e.target.value)}
          />
          <p className="text-caption text-ink-neutral sm:pt-3">Change the date whenever you change the content, so customers can see the policy was updated.</p>
        </div>
        {/* A plain textarea: a floating label would sit on top of the text once it scrolls. */}
        <div className="space-y-1.5">
          <label htmlFor={`legal-${tab}-body`} className="text-sm font-semibold">
            {LEGAL_PAGES[tab].title} text
          </label>
          <textarea
            id={`legal-${tab}-body`}
            maxLength={MAX_BODY}
            value={draft.body}
            spellCheck
            onChange={(e) => setDraft("body")(e.target.value)}
            aria-describedby={`legal-${tab}-count`}
            aria-invalid={dirty && !draft.body.trim() ? true : undefined}
            className={cn(
              "surface-well block min-h-[22rem] w-full resize-y rounded-control px-3.5 py-3 text-[13px] leading-6 outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-portal/60",
              dirty && !draft.body.trim() && "ring-2 ring-destructive/60"
            )}
          />
          <div className="flex items-center justify-between gap-3 text-caption">
            <span className="text-ink-destructive" role={dirty && !draft.body.trim() ? "alert" : undefined}>{dirty && !draft.body.trim() ? "The text can't be empty" : ""}</span>
            <span id={`legal-${tab}-count`} className={cn("tabular-nums", draft.body.length > MAX_BODY * 0.95 ? "text-ink-warning" : "text-ink-neutral")}>
              {draft.body.length.toLocaleString("en-IN")}/{MAX_BODY.toLocaleString("en-IN")}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!doc?.isDefault ? (
            <ButtonLoadingMorph type="button" variant="ghost" icon={RotateCcw} disabled={saving} onClick={restore}>
              Restore built-in
            </ButtonLoadingMorph>
          ) : null}
          <a
            href={LEGAL_PAGES[tab].path}
            target="_blank"
            rel="noopener"
            className="ml-auto inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-portal hover:bg-portal/10"
          >
            View page <ExternalLink className="size-4" aria-hidden />
          </a>
        </div>
      </div>

      {/* Save bar: sticks to the bottom of the screen while this editor is in view and there is
          something to save. Sticky (not fixed) so it never covers the profile's own save bar
          once the legal section has scrolled away. */}
      <AnimatePresence initial={false}>
        {anyDirty || saving ? (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={spring.sheet}
            className="glass-strong sticky bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+0.75rem)] z-raised flex flex-wrap items-center justify-between gap-2 rounded-sheet p-2.5 pl-4 shadow-float pointer-coarse:backdrop-blur-none lg:bottom-6"
          >
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
              <span className={cn("size-2 shrink-0 rounded-full", blocked ? "bg-destructive" : "bg-warning")} aria-hidden />
              <span className="min-w-0 truncate">
                {saving ? "Saving legal pages…" : blocked ? `Fix ${changedSlugs.filter((slug) => problemsOf(drafts[slug]).length).map(shortName).join(" and ")} first` : `${changedSlugs.map(shortName).join(" and ")} not saved`}
              </span>
            </span>
            <div className="flex gap-2">
              <ButtonLoadingMorph type="button" variant="ghost" icon={RotateCcw} disabled={saving} onClick={discard}>
                Discard
              </ButtonLoadingMorph>
              <ButtonLoadingMorph type="button" icon={Save} state={saveAction.state} loadingLabel="Saving…" successLabel="Saved" errorLabel="Check and retry" onClick={() => saveAction.run(save)}>
                {changedSlugs.length > 1 ? "Save both" : "Save"}
              </ButtonLoadingMorph>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {confirmSheet}
    </div>
  );
}
