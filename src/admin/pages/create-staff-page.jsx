import { useState } from "react";
import { apiJson } from "@/lib/api-json";
import { notify } from "@/lib/notify";

export function AssignTeamRole({ onAssigned }) {
  const [email, setEmail] = useState("");
  const [match, setMatch] = useState(null);
  const [role, setRole] = useState("STAFF");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fieldClass = "h-11 rounded-control border border-border bg-card px-3 text-sm";
  const actionClass = "h-11 rounded-control bg-portal px-4 text-sm font-semibold text-portal-foreground disabled:opacity-50";

  async function lookup(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMatch(null);
    try {
      const { account } = await apiJson(`/api/admin/staff/account?email=${encodeURIComponent(email.trim())}`, { auth: true });
      setMatch(account);
      if (!account) setMessage("No verified customer account found for that email.");
    } catch (error) {
      setMessage(error.message);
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
      setMatch(null);
      setEmail("");
      notify.success("Team role assigned");
      await onAssigned();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card space-y-3 rounded-card p-4" aria-labelledby="assign-team-role">
      <h2 id="assign-team-role" className="font-display text-title font-semibold">Assign a team role</h2>
      <p className="text-sm text-ink-neutral">Ask your teammate to sign up and verify their email first. Then search for their account.</p>
      <form onSubmit={lookup} className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 grow gap-1 text-sm font-medium sm:max-w-sm">
          Account email
          <input type="email" required maxLength={254} disabled={busy} value={email} onChange={(event) => {
            setEmail(event.target.value);
            setMatch(null);
            setMessage("");
          }} className={fieldClass} />
        </label>
        <button type="submit" disabled={busy} className={actionClass}>Find account</button>
      </form>
      {match && (
        <form onSubmit={assign} className="flex flex-wrap items-end gap-3 rounded-control bg-muted p-3">
          <div className="min-w-0 grow basis-44">
            <p className="font-semibold">{match.name}</p>
            <p className="break-all text-sm text-ink-neutral">{match.email}</p>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Team role
            <select value={role} onChange={(event) => setRole(event.target.value)} disabled={busy} className={fieldClass}>
              <option value="STAFF">Employee</option>
              <option value="RECEPTIONIST">Receptionist</option>
            </select>
          </label>
          <button type="submit" disabled={busy} className={actionClass}>Assign role</button>
        </form>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
