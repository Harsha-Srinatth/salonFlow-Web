"use client";

import { useEffect, useState } from "react";
import { Cake, Check, Gift, Sparkles } from "lucide-react";
import { notify } from "@/lib/notify";
import { useAuth } from "@/components/auth/auth-provider";
import { BrandDots, ResponsiveModal } from "@/components/kit";
import { cn } from "@/lib/utils";
import { updateCustomerProfile } from "@/lib/customer-profile";

/**
 * Visit-time prompts for the two profile fields the salon needs but may not have.
 *
 * Each one shows **only when that column is actually empty in the database** —
 * `gender === "UNSPECIFIED"` and `dateOfBirth === null`. Once a customer answers,
 * the value is on their account and the popup never appears for them again; there
 * is no local "already asked" flag that could drift out of sync with the real data.
 *
 * Gender comes first and alone: it decides which services, stylists and reward
 * cards the customer is shown, so it is the one that actually breaks the product
 * when missing. The birthday prompt only appears once gender is settled — asking
 * both at once reads as an interrogation and gets both dismissed.
 *
 * "Maybe later" hides them for the current browser session only, so the next visit
 * asks again. That is deliberate: these are worth re-asking, but trapping someone
 * in a modal they cannot close is not.
 */
const DISMISSED_KEY = "profile_prompts_dismissed";

const GENDER_CHOICES = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

/** Today as YYYY-MM-DD — a birthday can't be in the future. */
function todayIso() {
  const now = new Date();
  const pad = value => `${value}`.padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** True when the account has no usable gender. "OTHER" is an answer, so it doesn't count. */
export function needsGenderPrompt(appUser) {
  return !["MALE", "FEMALE", "OTHER"].includes(appUser?.gender);
}

/** True when the account has no date of birth stored. */
export function needsDateOfBirthPrompt(appUser) {
  return !appUser?.dateOfBirth;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad2 = (value) => `${value}`.padStart(2, "0");

/** Day / month / year as three pill selects: no native date picker (it differs on every phone). */
function BirthdayPicker({ value, onChange, disabled }) {
  const [y, m, d] = (value || "--").split("-");
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => `${thisYear - i}`);
  const update = (part, next) => {
    const parts = { y, m, d, [part]: next };
    onChange(parts.y && parts.m && parts.d ? `${parts.y}-${parts.m}-${parts.d}` : `${parts.y || ""}-${parts.m || ""}-${parts.d || ""}`);
  };
  const cls = "surface-well h-12 w-full min-w-0 rounded-full pr-1 pl-3 text-sm font-medium sm:px-4 sm:text-[0.9375rem] outline-none focus-visible:ring-2 focus-visible:ring-portal disabled:opacity-60";
  return (
    <fieldset className="grid grid-cols-[0.9fr_1.25fr_1.2fr] gap-1.5 sm:gap-2" disabled={disabled}>
      <legend className="sr-only">Date of birth</legend>
      <select aria-label="Day" value={d || ""} onChange={(e) => update("d", e.target.value)} className={cls}>
        <option value="">Day</option>
        {Array.from({ length: 31 }, (_, i) => pad2(i + 1)).map((v) => (
          <option key={v} value={v}>
            {Number(v)}
          </option>
        ))}
      </select>
      <select aria-label="Month" value={m || ""} onChange={(e) => update("m", e.target.value)} className={cls}>
        <option value="">Month</option>
        {MONTHS.map((label, i) => (
          <option key={label} value={pad2(i + 1)}>
            {label}
          </option>
        ))}
      </select>
      <select aria-label="Year" value={y || ""} onChange={(e) => update("y", e.target.value)} className={cls}>
        <option value="">Year</option>
        {years.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </fieldset>
  );
}

/** A full, real, past date. */
function isValidBirthday(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso > todayIso()) return false;
  const date = new Date(`${iso}T00:00:00`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

/**
 * Presentational half — no data fetching, so it can be rendered in isolation.
 * Returns null when the account has nothing left to fill in. A bottom sheet on phones, a dialog wider.
 *
 * @param {{ appUser: object, saving?: boolean, onSave: (updates: object) => Promise<void>, onDismiss: () => void }} props
 */
export function ProfileCompletionPromptsView({ appUser, saving = false, onSave, onDismiss }) {
  const [genderChoice, setGenderChoice] = useState("");
  const [dobDraft, setDobDraft] = useState("");

  const showGender = needsGenderPrompt(appUser);
  const showDob = !showGender && needsDateOfBirthPrompt(appUser);
  if (!showGender && !showDob) return null;

  if (showGender) {
    return (
      <ResponsiveModal
        open
        onOpenChange={(open) => (open ? null : onDismiss())}
        title="Who are we styling?"
        description="We'll show the services, stylists and reward cards meant for you."
        icon={Sparkles}
        size="sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-ink-neutral">Only used to personalise what you see.</p>
            <button type="button" disabled={saving} onClick={onDismiss} className="h-11 shrink-0 rounded-full px-4 text-sm font-semibold text-ink-neutral hover:bg-muted disabled:opacity-50">
              Maybe later
            </button>
          </div>
        }
      >
        <div role="radiogroup" aria-label="Gender" className="grid grid-cols-3 gap-2 py-1">
          {GENDER_CHOICES.map((choice) => {
            const active = genderChoice === choice.value;
            return (
              <button
                key={choice.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={saving}
                onClick={() => {
                  setGenderChoice(choice.value);
                  void onSave({ gender: choice.value });
                }}
                className={cn(
                  "inline-flex h-12 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors disabled:opacity-60",
                  active ? "bg-portal text-portal-foreground" : "surface-card surface-card-hover"
                )}
              >
                {active ? <Check className="size-4" aria-hidden /> : null}
                {choice.label}
              </button>
            );
          })}
        </div>
      </ResponsiveModal>
    );
  }

  const valid = isValidBirthday(dobDraft);
  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => (open ? null : onDismiss())}
      title="When's your birthday?"
      description="We'll send you a birthday-month treat."
      icon={Cake}
      tone="gold"
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" disabled={saving} onClick={onDismiss} className="h-12 shrink-0 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-ink-neutral hover:bg-muted disabled:opacity-50 sm:px-5">
            Maybe later
          </button>
          <button
            type="button"
            disabled={saving || !valid}
            onClick={() => void onSave({ dateOfBirth: dobDraft })}
            className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-portal px-4 text-sm font-semibold whitespace-nowrap text-portal-foreground sm:px-6 shadow-soft transition-opacity disabled:opacity-45 sm:flex-none"
          >
            {saving ? <BrandDots /> : <Gift className="size-4" aria-hidden />}
            {saving ? "Saving" : "Save birthday"}
          </button>
        </div>
      }
    >
      <div className="space-y-3 py-1">
        <BirthdayPicker value={dobDraft} onChange={setDobDraft} disabled={saving} />
        <p className="flex items-center gap-2 text-caption text-ink-neutral">
          <Gift className="size-3.5 shrink-0 text-ink-warning" aria-hidden /> Used only for your birthday treat, never shared.
        </p>
      </div>
    </ResponsiveModal>
  );
}

/** Container: reads the signed-in customer and persists answers. */
export function ProfileCompletionPrompts() {
  const { appUser, loading, refresh } = useAuth();
  const [dismissed, setDismissed] = useState(
    () => typeof window !== "undefined" && window.sessionStorage.getItem(DISMISSED_KEY) === "1"
  );
  const [saving, setSaving] = useState(false);
  // A brief pause so the first popup lands on a painted page rather than over a
  // still-loading dashboard.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  if (loading || !ready || dismissed) return null;
  if (!appUser || appUser.role !== "USER") return null;

  function dismissForSession() {
    if (typeof window !== "undefined") window.sessionStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  }

  async function handleSave(updates) {
    setSaving(true);
    try {
      await updateCustomerProfile(updates);
      // Refreshing is what closes this popup and lets the next one take its
      // place — the dialogs are driven by the saved account, not local state.
      await refresh();
      notify.success(
        updates.gender ? "Saved. Your services are tailored now" : "Birthday saved"
      );
    } catch (error) {
      notify.error(error.message ?? "Couldn't save that. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ProfileCompletionPromptsView
      appUser={appUser}
      saving={saving}
      onSave={handleSave}
      onDismiss={dismissForSession}
    />
  );
}
