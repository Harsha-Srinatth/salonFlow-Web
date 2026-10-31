import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { BellOff, CalendarCheck, Link2Off } from "lucide-react"
import { toast } from "@/lib/notify"
import { AuthPageShell } from "@/auth/components/auth-page-shell"
import { unsubscribeFromEmails } from "@/lib/auth/auth-client"
import { ButtonLoadingMorph } from "@/components/kit/button-loading-morph"

/**
 * Landing page of the unsubscribe link in promotional emails. No sign-in: the signed token is
 * enough, and it can only do this one thing. A press rather than on load, so a mail scanner
 * opening the link does not unsubscribe anyone. Providers that support it use the one-click
 * header instead.
 */
export default function EmailUnsubscribePage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get("token") ?? ""
  const [status, setStatus] = useState(token ? "ready" : "invalid")

  async function handleUnsubscribe() {
    setStatus("working")
    try {
      setStatus((await unsubscribeFromEmails(token)) ? "done" : "invalid")
    } catch {
      setStatus("ready")
      toast.error("Couldn't reach the server. Please try again.")
    }
  }

  if (status === "done") {
    return (
      <AuthPageShell
        title="You're unsubscribed"
        subtitle="You won't get promotional emails from us any more."
        sideTitle="All set"
        sideDescription="You'll still get emails about your own appointments and account."
        sideCards={[{ icon: CalendarCheck, text: "Booking emails stay on" }]}
      >
        <p className="text-sm text-ink-neutral">
          Changed your mind? You can turn offers back on from your{" "}
          <Link to="/user-dashboard/profile" className="font-semibold text-ink-primary underline underline-offset-2">
            profile
          </Link>
          .
        </p>
      </AuthPageShell>
    )
  }

  if (status === "invalid") {
    return (
      <AuthPageShell
        title="This link isn't valid"
        subtitle="Signed in already?"
        subtitleLink="/user-dashboard/profile"
        subtitleLinkLabel="Manage email preferences"
        sideTitle="Email preferences"
        sideDescription="You can also manage offers from your profile."
        sideCards={[{ icon: Link2Off, text: "Link not recognised" }]}
      >
        <p className="text-sm text-ink-neutral">Open the link from the email again, or turn off offers from your profile after signing in.</p>
      </AuthPageShell>
    )
  }

  return (
    <AuthPageShell
      title="Unsubscribe from offers"
      subtitle="You'll stop getting promotional emails from Sahasra."
      sideTitle="Email preferences"
      sideDescription="Booking confirmations and reminders are not affected."
      sideCards={[{ icon: CalendarCheck, text: "Booking emails stay on" }]}
    >
      <ButtonLoadingMorph state={status === "working" ? "loading" : "idle"} icon={BellOff} size="lg" fullWidth loadingLabel="Updating…" onClick={handleUnsubscribe}>
        Unsubscribe
      </ButtonLoadingMorph>
    </AuthPageShell>
  )
}
