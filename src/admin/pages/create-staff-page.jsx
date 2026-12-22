import { ConciergeBell } from "lucide-react";
import { Check, EnvelopeSimple as Mail, MagnifyingGlass as Search, Scissors } from "@phosphor-icons/react";
import { useState } from "react";
import { AnimatedTabBar, ButtonLoadingMorph, FloatingLabelInput } from "@/components/kit";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { apiJson } from "@/lib/api-json";
import { notify } from "@/lib/notify";

const ROLES = [
  { value: "STAFF", label: "Employee", icon: Scissors },
  { value: "RECEPTIONIST", label: "Receptionist", icon: ConciergeBell },
];

const errorText = (error) => (error instanceof Error ? error.message : `${error ?? ""}`) || "Something went wrong. Try again.";

/**
 * Add a teammate: they sign up and verify their email as a customer first, then the admin finds that
 * account and gives it a team role (`GET /api/admin/staff/account`, `POST /api/admin/staff`).
 * Rendered inside the Team page's "Add teammate" sheet; `bare` drops the card chrome.
 */
export function AssignTeamRole({ onAssigned, bare = false }) {
  const [email, setEmail] = useState("");
  const [match, setMatch] = useState(null);
  const [role, setRole] = useState("STAFF");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function lookup(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    setMatch(null);
    try {
      const { account } = await apiJson(`/api/admin/staff/account?email=${encodeURIComponent(email.trim())}`, { auth: true });
      setMatch(account);
      if (!account) setMessage("No verified customer account uses that email.");
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function assign(event) {
    event.preventDefault();
    if (!match || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await apiJson("/api/admin/staff", { auth: true, method: "POST", body: { accountId: match.id, role } });
    } catch (error) {
      setMessage(errorText(error));
      setBusy(false);
      return;
    }
    notify.success(`${match.name ?? "Teammate"} added`, { description: role === "STAFF" ? "Give them services in Permissions so clients can book them." : undefined });
    setMatch(null);
    setEmail("");
    setBusy(false);
    // The role is given at this point; whatever the caller does next (refresh, close) can't undo it.
    try {
      await onAssigned?.();
    } catch {
      // The caller shows its own load errors.
    }
  }

  return (
    <section className={bare ? "space-y-4" : "surface-card space-y-4 rounded-card p-4 sm:p-5"} aria-label="Add a teammate">
      <ol className="surface-well space-y-1.5 rounded-2xl p-3 text-sm text-ink-neutral">
        <li><span className="font-semibold text-foreground tabular-nums">1.</span> Your teammate signs up on Sahasra and verifies their email.</li>
        <li><span className="font-semibold text-foreground tabular-nums">2.</span> Find their account here and pick a role.</li>
      </ol>
      <form onSubmit={lookup} className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <FloatingLabelInput
          label="Their account email"
          icon={Mail}
          type="email"
          required
          maxLength={254}
          autoComplete="off"
          disabled={busy}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setMatch(null);
            setMessage("");
          }}
          className="min-w-0 flex-1"
        />
        <ButtonLoadingMorph type="submit" variant="secondary" icon={Search} disabled={busy || !email.trim()} className="sm:shrink-0">
          Find
        </ButtonLoadingMorph>
      </form>
      {match ? (
        <form onSubmit={assign} className="surface-card space-y-3 rounded-2xl p-3">
          <div className="flex items-center gap-3">
            <AvatarBadge name={match.name} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{match.name}</p>
              <p className="break-all text-caption text-ink-neutral">{match.email}</p>
            </div>
          </div>
          <AnimatedTabBar fullWidth label="Team role" items={ROLES} value={role} onChange={setRole} />
          <ButtonLoadingMorph type="submit" icon={Check} fullWidth disabled={busy}>
            Add as {role === "STAFF" ? "employee" : "receptionist"}
          </ButtonLoadingMorph>
        </form>
      ) : null}
      {message ? <p role="status" className="text-sm text-ink-warning">{message}</p> : null}
    </section>
  );
}
