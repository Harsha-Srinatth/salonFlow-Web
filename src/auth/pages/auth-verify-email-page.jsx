import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { CalendarCheck, Link2Off, LogIn, Mail, MailCheck, Send, ShieldCheck } from "lucide-react"
import { toast } from "@/lib/notify"
import { AuthPageShell } from "@/auth/components/auth-page-shell"
import { getFirebaseAuthErrorMessage } from "@/auth/lib/auth-errors"
import { confirmEmailAddress, resendEmailVerification } from "@/lib/auth/auth-client"
import { ButtonLoadingMorph } from "@/components/kit/button-loading-morph"
import { FloatingLabelInput } from "@/components/kit/floating-label-input"
import { SuccessBurst } from "@/components/motion/success-burst"

/**
 * Where the emailed confirmation link lands.
 *
 * Confirming takes a press of the button rather than happening on load: mail scanners open links
 * by themselves, and an account should be activated by its owner, not by a scanner. The token goes
 * to the server in a POST body, so it never reaches an access log.
 */
export default function AuthVerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get("token") ?? ""
  // ready -> checking -> VERIFIED | ALREADY_VERIFIED | EXPIRED | INVALID
  const [status, setStatus] = useState(token ? "ready" : "INVALID")
  const [email, setEmail] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleConfirm() {
    setStatus("checking")
    try {
      setStatus(await confirmEmailAddress(token))
    } catch (error) {
      setStatus("ready")
      toast.error(getFirebaseAuthErrorMessage(error))
    }
  }

  async function handleResend(event) {
    event.preventDefault()
    if (!email.includes("@")) {
      toast.error("Enter the email you signed up with")
      return
    }
    setSending(true)
    try {
      await resendEmailVerification(email.trim())
      setSent(true)
    } catch (error) {
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  if (status === "VERIFIED" || status === "ALREADY_VERIFIED") {
    return (
      <AuthPageShell
        title={status === "VERIFIED" ? "Email confirmed" : "Already confirmed"}
        subtitle={status === "VERIFIED" ? "Your account is ready." : "This link was used before, and your account is ready."}
        sideTitle="You're in"
        sideDescription="Sign in to book your first visit."
        sideCards={[
          { icon: MailCheck, text: "Email confirmed" },
          { icon: CalendarCheck, text: "Ready to book" },
        ]}
      >
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <SuccessBurst size={88} label="Email confirmed" />
          </div>
          <Link
            to="/auth/login"
            replace
            className="tap flex h-12 items-center justify-center gap-2 rounded-control bg-portal text-sm font-semibold text-portal-foreground"
          >
            <LogIn className="size-4" aria-hidden /> Sign in
          </Link>
        </div>
      </AuthPageShell>
    )
  }

  if (status === "EXPIRED" || status === "INVALID") {
    return (
      <AuthPageShell
        title={status === "EXPIRED" ? "This link has expired" : "This link isn't valid"}
        subtitle="Already confirmed?"
        subtitleLink="/auth/login"
        subtitleLinkLabel="Sign in"
        sideTitle="Need a new link?"
        sideDescription="Confirmation links work once and expire. A new one takes a moment."
        sideCards={[{ icon: Link2Off, text: "Expired or replaced link" }]}
      >
        {sent ? (
          <div className="flex items-start gap-3 rounded-2xl bg-card p-4 ring-1 ring-inset ring-border" aria-live="polite">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-ink-primary" aria-hidden />
            <p className="text-sm text-ink-neutral">If that address is waiting to be confirmed, a new link is on its way. Check your inbox and spam folder.</p>
          </div>
        ) : (
          <form onSubmit={handleResend} className="space-y-4">
            <FloatingLabelInput label="Email" icon={Mail} type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
            <ButtonLoadingMorph type="submit" state={sending ? "loading" : "idle"} icon={Send} size="lg" fullWidth loadingLabel="Sending…">
              Send a new link
            </ButtonLoadingMorph>
          </form>
        )}
      </AuthPageShell>
    )
  }

  return (
    <AuthPageShell
      title="Confirm your email"
      subtitle="One tap and your account is ready."
      sideTitle="Almost there"
      sideDescription="Confirming your email activates your Sahasra account."
      sideCards={[{ icon: ShieldCheck, text: "Keeps your account yours" }]}
    >
      <ButtonLoadingMorph state={status === "checking" ? "loading" : "idle"} icon={MailCheck} size="lg" fullWidth loadingLabel="Confirming…" onClick={handleConfirm}>
        Confirm my email
      </ButtonLoadingMorph>
    </AuthPageShell>
  )
}
