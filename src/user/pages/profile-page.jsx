"use client";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { BellRinging as BellRing, Cake, CalendarCheck, Check, CaretRight as ChevronRight, Crown, Gift, Medal, SignOut as LogOut, UsersThree, Wallet, EnvelopeSimple as Mail, Moon, PencilSimple as Pencil, Phone, Sun, User, UserCircle as UserRound, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { useAppThemeToggle } from "@/components/theme-provider";
import { Avatar, BrandLoader, ButtonLoadingMorph, FloatingLabelInput, useAsyncAction } from "@/components/kit";
import { haptic, spring } from "@/components/motion/presets";
import { calculateAge, getEmailPreferences, updateCustomerProfile, updateEmailPreferences } from "@/lib/customer-profile";
import { formatPhone } from "@/lib/format";
import { formatIsoDate } from "@/lib/salon-date";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { UserLayout } from "../portal/user-layout";
import { useCustomerText, useInvite } from "../portal/user-frame-context";
import { resetLoyalty, useLoyalty } from "../lib/use-loyalty";
import { UserNumber } from "@/components/kit-extra/user-number";

const GENDERS = [
  { value: "FEMALE", label: "Female" },
  { value: "MALE", label: "Male" },
  { value: "OTHER", label: "Other" },
];
const GENDER_LABELS = Object.fromEntries(GENDERS.map((g) => [g.value, g.label]));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => `${n}`.padStart(2, "0");

/** Today as YYYY-MM-DD on this device; a birthday can't be in the future. */
function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Birthday as three selects (day / month / year). The contract reserves DateStrip for booking
 * dates and bans <input type="date">; a birthday needs year-level jumps, which selects do best.
 */
function BirthdayField({ value, onChange }) {
  const [y, m, d] = (value || "--").split("-");
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => `${thisYear - i}`);
  const days = Array.from({ length: 31 }, (_, i) => pad(i + 1));
  const update = (part, v) => {
    const next = { y, m, d, [part]: v };
    if (!next.y && !next.m && !next.d) return onChange("");
    const iso = `${next.y || ""}-${next.m || ""}-${next.d || ""}`;
    onChange(iso);
  };
  const cls = "surface-well h-12 w-full min-w-0 rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-portal";
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 flex items-center gap-2 text-caption font-semibold text-ink-neutral">
        <Cake className="size-4 text-portal" aria-hidden /> Birthday
      </legend>
      <div className="grid grid-cols-[1fr_1.2fr_1.4fr] gap-2">
        <select aria-label="Day" value={d || ""} onChange={(e) => update("d", e.target.value)} className={cls}>
          <option value="">Day</option>
          {days.map((v) => (
            <option key={v} value={v}>
              {Number(v)}
            </option>
          ))}
        </select>
        <select aria-label="Month" value={m || ""} onChange={(e) => update("m", e.target.value)} className={cls}>
          <option value="">Month</option>
          {MONTHS.map((label, i) => (
            <option key={label} value={pad(i + 1)}>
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
      </div>
    </fieldset>
  );
}

function InfoRow({ icon: Icon, label, children, onClick }) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp type={onClick ? "button" : undefined} onClick={onClick} aria-label={onClick ? `Edit ${label.toLowerCase()}` : undefined} className={cn("group flex w-full items-center gap-4 py-3 text-left", onClick && "-mx-2 rounded-2xl px-2 transition-colors hover:bg-muted/60")}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/10 text-portal">
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-caption text-ink-neutral">{label}</p>
        <div className="truncate text-[15px] font-semibold">{children}</div>
      </div>
      {onClick ? <Pencil className="size-4 shrink-0 text-ink-neutral opacity-70 transition-opacity group-hover:opacity-100" aria-hidden /> : null}
    </Comp>
  );
}

function Switch({ on, reduce }) {
  return (
    <span className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", on ? "bg-portal" : "bg-muted-foreground/30")} aria-hidden>
      <motion.span layout={!reduce} transition={spring.snappy} className={cn("size-6 rounded-full bg-white shadow-soft", on && "ml-auto")} />
    </span>
  );
}

/** Offers and booking updates are separate choices. Offers stay off until the customer turns them on. */
function EmailPreferences({ reduce }) {
  const text = useCustomerText();
  const [preferences, setPreferences] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getEmailPreferences()
      .then((value) => {
        if (!cancelled) setPreferences(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!preferences) return null;

  async function toggle(key) {
    const previous = preferences;
    setPreferences({ ...preferences, [key]: !preferences[key] });
    try {
      setPreferences(await updateEmailPreferences({ [key]: !previous[key] }));
    } catch (error) {
      setPreferences(previous);
      notify.error(error instanceof Error ? error.message : text("Could not update your email preferences", "ఈమెయిల్ ఎంపికలు మారలేదు"));
    }
  }

  return (
    <section className="surface-card rounded-card p-2" aria-label={text("Email preferences", "ఈమెయిల్ ఎంపికలు")}>
      <SettingRow icon={BellRing} label={text("Offers by email", "ఆఫర్లు ఈమెయిల్‌లో")} onClick={() => toggle("marketingEmails")} trailing={<Switch on={preferences.marketingEmails} reduce={reduce} />} />
      <SettingRow icon={CalendarCheck} label={text("Booking updates by email", "బుకింగ్ అప్‌డేట్లు ఈమెయిల్‌లో")} onClick={() => toggle("bookingEmails")} trailing={<Switch on={preferences.bookingEmails} reduce={reduce} />} />
    </section>
  );
}

function SettingRow({ icon: Icon, label, onClick, to, trailing, tone }) {
  const cls = cn("flex h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold transition-colors hover:bg-muted", tone === "danger" && "text-ink-destructive hover:bg-destructive/10");
  const inner = (
    <>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", tone === "danger" ? "bg-destructive/12" : "surface-well")}>
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className="flex-1">{label}</span>
      {trailing ?? <ChevronRight className="size-4 text-ink-neutral" aria-hidden />}
    </>
  );
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

const Unset = ({ children }) => <span className="text-sm font-normal text-ink-neutral">{children}</span>;

export default function UserProfilePage() {
  const text = useCustomerText();
  const { appUser, loading, logout, refresh } = useAuth();
  const { isDark, toggleTheme } = useAppThemeToggle();
  const openInvite = useInvite();
  const reduce = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", gender: "", dateOfBirth: "" });
  const save = useAsyncAction({ successMs: 700 });
  const { overview, loading: loyaltyLoading } = useLoyalty({ enabled: appUser?.role === "USER" });

  // Re-seed the draft whenever the editor opens or the saved profile changes.
  useEffect(() => {
    if (!appUser) return;
    setForm({ name: appUser.name ?? "", gender: GENDER_LABELS[appUser.gender] ? appUser.gender : "", dateOfBirth: appUser.dateOfBirth ?? "" });
  }, [appUser, editing]);

  const dirty = useMemo(
    () => form.name.trim() !== (appUser?.name ?? "") || form.gender !== (GENDER_LABELS[appUser?.gender] ? appUser.gender : "") || form.dateOfBirth !== (appUser?.dateOfBirth ?? ""),
    [appUser, form]
  );
  const dobValid = !form.dateOfBirth || (/^\d{4}-\d{2}-\d{2}$/.test(form.dateOfBirth) && form.dateOfBirth <= todayIso() && !Number.isNaN(new Date(`${form.dateOfBirth}T00:00:00`).getTime()));
  const nameError = form.name.trim() ? undefined : "Name is required";
  const canSave = !nameError && dobValid && dirty && save.state !== "loading";

  async function handleSave() {
    try {
      await updateCustomerProfile({
        name: form.name.trim(),
        // Omit rather than send "": there is no way to un-answer gender once it's set.
        ...(form.gender ? { gender: form.gender } : {}),
        dateOfBirth: form.dateOfBirth,
      });
      await refresh();
      notify.success(text("Profile saved", "వివరాలు సేవ్ అయ్యాయి"));
      setTimeout(() => setEditing(false), 600);
    } catch (error) {
      notify.error(text("Couldn't save your profile", "వివరాలు సేవ్ కాలేదు"), { description: error.message });
      throw error;
    }
  }

  if (loading || !appUser) {
    return (
      <UserLayout pageTitle="Profile">
        <BrandLoader className="py-24" label="Loading" />
      </UserLayout>
    );
  }

  const segment = `${appUser.membershipSegment ?? "FREE"}`.toUpperCase();
  const member = segment !== "FREE";
  const age = calculateAge(form.dateOfBirth);

  return (
    <UserLayout pageTitle="Profile" subtitle="Your details and preferences" width="md">
      <div className="space-y-4">
        <motion.section
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring.soft}
          className="surface-lacquer flex flex-wrap items-center gap-4 rounded-card p-5 sm:p-6"
        >
          <Avatar name={appUser.name} size="xl" className="ring-2 ring-white/25" />
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="truncate font-display text-title">{appUser.name}</h2>
            <p className="truncate text-caption text-white/75">{appUser.email}</p>
          </div>
          <Link
            to="/user-dashboard/membership"
            className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold", member ? "bg-white text-[hsl(var(--lacquer-base))]" : "bg-white/12 text-white ring-1 ring-inset ring-white/20 hover:bg-white/18")}
          >
            <Crown className="size-4" aria-hidden />
            {member ? segment.charAt(0) + segment.slice(1).toLowerCase() : text("Free", "ఫ్రీ")}
          </Link>
        </motion.section>

        <nav aria-label={text("Your rewards", "మీ గిఫ్ట్‌లు")} className="surface-card grid grid-cols-3 divide-x divide-border/60 rounded-card">
          {[
            { key: "wallet", icon: Wallet, label: text("Wallet", "వాలెట్"), to: "/user-dashboard/loyalty", value: Number(overview?.walletBalance ?? 0), money: true },
            { key: "friends", icon: UsersThree, label: text("Friends invited", "పిలిచిన వారు"), to: "/user-dashboard/loyalty#referrals", value: Number(overview?.totalReferred ?? 0) },
            { key: "plan", icon: Crown, label: text("Plan", "ప్లాన్"), to: "/user-dashboard/membership", word: member ? segment.charAt(0) + segment.slice(1).toLowerCase() : text("Free", "ఫ్రీ") },
          ].map(({ key, icon: Icon, label, to, value, money, word }) => (
            <Link key={key} to={to} className="min-w-0 px-2 py-3.5 text-center transition-colors first:rounded-l-card last:rounded-r-card hover:bg-muted/60">
              {word ? (
                <span className="block truncate font-display text-[1.25rem] leading-tight">{word}</span>
              ) : loyaltyLoading ? (
                <span className="mx-auto block h-6 w-12 animate-pulse rounded-full bg-muted" aria-hidden />
              ) : (
                <UserNumber value={value} money={money} className="block font-display text-[1.25rem] leading-tight" />
              )}
              <span className="mt-0.5 inline-flex items-center gap-1 text-micro font-semibold text-ink-neutral">
                <Icon className={cn("size-3.5 shrink-0", key === "plan" && member && "text-gold")} aria-hidden /> <span className="truncate">{label}</span>
              </span>
            </Link>
          ))}
        </nav>

        <section className="surface-card rounded-card p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="section-title">{text("Details", "నా వివరాలు")}</h2>
            {editing ? null : (
              <button type="button" onClick={() => setEditing(true)} className="surface-well inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold hover:bg-muted">
                <Pencil className="size-4" aria-hidden /> {text("Edit", "మార్చండి")}
              </button>
            )}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {editing ? (
              <motion.div key="edit" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft} className="space-y-5 pt-2">
                <FloatingLabelInput label={text("Name", "పేరు")} icon={User} maxLength={120} autoComplete="name" value={form.name} error={nameError} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} />
                <div>
                  <p className="mb-2 flex items-center gap-2 text-caption font-semibold text-ink-neutral">
                    <UserRound className="size-4 text-portal" aria-hidden /> {text("Gender", "మీరు")}
                  </p>
                  <LayoutGroup id="profile-gender">
                    <div role="radiogroup" aria-label={text("Gender", "మీరు")} className="surface-well grid grid-cols-3 gap-1 rounded-full p-1">
                      {GENDERS.map((g) => {
                        const active = form.gender === g.value;
                        return (
                          <button
                            key={g.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              haptic("tap");
                              setForm((prev) => ({ ...prev, gender: g.value }));
                            }}
                            className={cn("relative h-10 rounded-full text-sm font-semibold", active ? "text-foreground" : "text-ink-neutral")}
                          >
                            {active ? <motion.span layoutId="gender-pill" transition={reduce ? { duration: 0 } : spring.snappy} className="absolute inset-0 rounded-full bg-card shadow-soft" /> : null}
                            <span className="relative">{text(g.label, { MALE: "పురుషుడు", FEMALE: "మహిళ", OTHER: "ఇతరులు" }[g.value])}</span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                </div>
                <div>
                  <BirthdayField value={form.dateOfBirth} onChange={(v) => setForm((prev) => ({ ...prev, dateOfBirth: v }))} />
                  <p className={cn("mt-1.5 h-4 text-caption", dobValid ? "text-ink-neutral" : "text-ink-destructive")}>{!dobValid ? text("Pick a full, past date", "పూర్తి తేదీ ఎంచుకోండి") : age !== null ? text(`${age} yrs`, `${age} ఏళ్లు`) : ""}</p>
                </div>
                <div className="flex gap-2 pt-1">
                  <ButtonLoadingMorph state={save.state} icon={Check} className="flex-1" disabled={!canSave} onClick={() => save.run(handleSave)} successLabel="Saved">
                    {text("Save", "సేవ్ చేయండి")}
                  </ButtonLoadingMorph>
                  <ButtonLoadingMorph variant="secondary" icon={X} disabled={save.state === "loading"} onClick={() => setEditing(false)}>
                    {text("Cancel", "వద్దు")}
                  </ButtonLoadingMorph>
                </div>
              </motion.div>
            ) : (
              <motion.div key="view" initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft} className="divide-y divide-border">
                <InfoRow icon={Mail} label={text("Email", "ఈమెయిల్")}>
                  {appUser.email}
                </InfoRow>
                {appUser.phone ? (
                  <InfoRow icon={Phone} label={text("Phone", "ఫోన్")}>
                    {formatPhone(appUser.phone)}
                  </InfoRow>
                ) : null}
                <InfoRow icon={UserRound} label={text("Gender", "మీరు")} onClick={() => setEditing(true)}>
                  {GENDER_LABELS[appUser.gender] ?? <Unset>{text("Add gender", "జెండర్ చేర్చండి")}</Unset>}
                </InfoRow>
                <InfoRow icon={Cake} label={text("Birthday", "పుట్టిన రోజు")} onClick={() => setEditing(true)}>
                  {appUser.dateOfBirth ? formatIsoDate(appUser.dateOfBirth, { day: "numeric", month: "long", year: "numeric" }) : <Unset>{text("Add birthday", "పుట్టిన రోజు చేర్చండి")}</Unset>}
                </InfoRow>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <h2 className="section-title px-1 pt-3">{text("Notifications", "నోటిఫికేషన్లు")}</h2>
        <EmailPreferences reduce={reduce} />

        <h2 className="section-title px-1 pt-3">{text("Rewards and plan", "గిఫ్ట్‌లు, ప్లాన్")}</h2>
        <section className="surface-card rounded-card p-2" aria-label={text("Rewards and plan", "గిఫ్ట్‌లు, ప్లాన్")}>
          <SettingRow icon={Medal} label={text("My rewards and wallet", "నా గిఫ్ట్‌లు, వాలెట్")} to="/user-dashboard/loyalty" />
          <SettingRow icon={Gift} label={text("Invite a friend", "స్నేహితులకు లింక్ పంపండి")} onClick={openInvite} />
          <SettingRow icon={Crown} label={text("Membership", "మెంబర్‌షిప్")} to="/user-dashboard/membership" />
        </section>

        <h2 className="section-title px-1 pt-3">{text("App", "యాప్")}</h2>
        <section className="surface-card rounded-card p-2" aria-label={text("App settings", "యాప్ సెట్టింగ్స్")}>
          <SettingRow
            icon={isDark ? Sun : Moon}
            label={isDark ? text("Light mode", "లైట్ మోడ్") : text("Dark mode", "డార్క్ మోడ్")}
            onClick={toggleTheme}
            trailing={<Switch on={isDark} reduce={reduce} />}
          />
        </section>

        <button
          type="button"
          onClick={() => {
            resetLoyalty();
            void logout();
          }}
          className="surface-card mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-ink-destructive transition-colors hover:bg-destructive/10"
        >
          <LogOut className="size-[18px]" aria-hidden /> {text("Sign out", "లాగ్ అవుట్")}
        </button>
      </div>
    </UserLayout>
  );
}
