import { GOOGLE_RATING } from "@/lib/public-claims";
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowCounterClockwise as RotateCcw,
  ArrowRight,
  ChatCircleText,
  CheckCircle,
  EnvelopeOpen,
  EnvelopeSimple as Mail,
  Gift,
  LockSimple as Lock,
  PencilSimple as Pencil,
  Phone,
  Star,
  User,
  Wallet,
} from "@phosphor-icons/react"
import { toast } from "@/lib/notify";
import { useAuth } from "@/components/auth/auth-provider"
import { AuthDivider, AuthPageShell, GoogleButton, GoogleLogo } from "@/auth/components/auth-page-shell"
import { getFirebaseAuthErrorMessage } from "@/auth/lib/auth-errors"
import { isValidE164Phone, toE164Phone } from "@/auth/lib/phone"
import { isValidFullName, mapGenderToApi } from "@/auth/lib/validation"
import { getDashboardPathByRole } from "@/lib/auth/role-routing"
import { destroyRecaptcha } from "@/lib/firebase/recaptcha"
import {
  assertOtpVerifyNotLocked,
  clearOtpVerifyGuards,
  getOtpResendWaitMs,
  recordOtpSend,
  recordOtpVerifyFailure,
} from "@/lib/otp-throttle"
import {
  beginSignupSession,
  cancelPendingSignup,
  completeVerifiedSignup,
  emailExists,
  endSignupSession,
  getAuthConfig,
  phoneExists,
  refreshEmailVerified,
  registerWithEmail,
  resendEmailVerification,
  resendSignupVerificationEmail,
  sendSignupPhoneOtp,
  setPendingSignupGender,
  setPendingSignupName,
  setPendingSignupPhone,
  setPendingSignupReferralCode,
  setPendingSignupRole,
  signInWithGoogle,
  startEmailSignup,
  syncSessionWithBackend,
  verifySignupPhoneOtp,
} from "@/lib/auth/auth-client"
import { spring, variants } from "@/components/motion/presets"
import { BrandDots } from "@/components/kit/brand-loader"
import { ButtonLoadingMorph } from "@/components/kit/button-loading-morph"
import { FloatingLabelInput } from "@/components/kit/floating-label-input"
import { OtpInput } from "@/components/kit/otp-input"
import { cn } from "@/lib/utils"

const genderOptions = ["Male", "Female", "Other"]

/** Two short bars and "Step n of 2" above the card title; the next step is named so nothing surprises. */
function SignupProgress({ current, note }) {
  return (
    <div className="mb-5" aria-label={`Step ${current + 1} of 2`}>
      <div className="grid grid-cols-2 gap-1.5" aria-hidden>
        {[0, 1].map(i => (
          <span key={i} className="h-1.5 overflow-hidden rounded-full bg-muted">
            <motion.span className="block h-full origin-left rounded-full bg-portal" initial={false} animate={{ scaleX: i <= current ? 1 : 0 }} transition={spring.soft} />
          </span>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-caption">
        <span className="font-semibold tabular-nums">Step {current + 1} of 2</span>
        <span className="truncate text-ink-neutral">{note}</span>
      </div>
    </div>
  )
}

/**
 * How often the page re-asks Firebase whether the emailed link has been opened.
 * The click happens in another tab or another app entirely, so nothing pushes it
 * here — but a customer sitting on this screen expects it to notice within a
 * couple of seconds, and this is cheap (a token refresh against Firebase, not
 * this app's API).
 */
const EMAIL_POLL_INTERVAL_MS = 3000

function calculatePasswordStrength(password) {
  let strength = 0
  if (password.length >= 8) strength += 1
  if (/[a-z]+/.test(password)) strength += 1
  if (/[A-Z]+/.test(password)) strength += 1
  if (/[0-9]+/.test(password)) strength += 1
  if (/[@$!%*?&]+/.test(password)) strength += 1
  return strength
}

/** Shown in full on the verify step — spotting a typo in the address is the whole point of the step. */
function describeEmail(email) {
  return `${email ?? ""}`.trim()
}

/**
 * A single verification factor's card on the verify step.
 * Both factors get identical treatment on purpose — neither is "the real one",
 * and the account exists only once both are green.
 */
function VerificationRow({ icon: Icon, label, target, verified, children }) {
  return (
    <motion.div
      layout
      transition={spring.soft}
      className={cn("rounded-2xl p-4 transition-colors duration-300", verified ? "bg-success/10 ring-1 ring-inset ring-success/35" : "surface-card")}
    >
      <div className="flex items-start gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", verified ? "bg-success/15 text-ink-success" : "bg-portal/10 text-ink-primary")}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={verified ? "ok" : "wait"} initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={spring.bouncy} className="grid">
              {verified ? <CheckCircle className="size-5" weight="fill" aria-hidden /> : <Icon className="size-5" weight="duotone" aria-hidden />}
            </motion.span>
          </AnimatePresence>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{label}</p>
            {verified ? <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-success/15 px-2.5 text-caption font-semibold text-ink-success">Verified</span> : null}
          </div>
          <p className="mt-0.5 truncate text-caption text-ink-neutral">{target}</p>
          {verified ? null : <div className="mt-3">{children}</div>}
        </div>
      </div>
    </motion.div>
  )
}

/** Required choice, nothing preselected (see the comment on `gender` state). */
function GenderChoice({ value, onChange, disabled }) {
  return (
    <div>
      <p id="gender-label" className="mb-2 px-1 text-sm font-semibold">
        Gender
      </p>
      <div role="radiogroup" aria-labelledby="gender-label" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
        {genderOptions.map(option => {
          const selected = value === option
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option)}
              className={cn(
                "relative h-11 rounded-full text-sm font-semibold transition-colors disabled:opacity-55",
                selected ? "text-foreground" : "text-ink-neutral hover:text-foreground"
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="signup-gender-pill"
                  className="absolute inset-0 rounded-full bg-card shadow-[0_0_0_1px_hsl(var(--hairline)),0_2px_6px_-2px_hsl(var(--shadow-color)/0.25)]"
                  transition={spring.snappy}
                />
              ) : null}
              <span className="relative">{option}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-1.5 px-1 text-caption text-ink-neutral">Helps us suggest the right services and stylists.</p>
    </div>
  )
}

const EMAIL_RE = /^\S+@\S+\.\S+$/

/** Answers meaning "no account for this Google sign-in yet", which is what signup expects to hear. */
const NO_ACCOUNT_MESSAGES = new Set(["ACCOUNT_NOT_FOUND", "Phone number is required for registration"])
const EMAIL_RESEND_WAIT_SECONDS = 60

/** Optional, unticked unless the customer ticks it, and never a condition of signing up. */
function MarketingConsent({ checked, onChange, disabled }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl surface-well px-4 py-3">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-[hsl(var(--primary))]"
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">Send me offers by email</span>
        <span className="block text-caption text-ink-neutral">Optional. Unsubscribe any time.</span>
      </span>
    </label>
  )
}

export default function SignupPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { appUser, loading, refresh } = useAuth()
  const referralCode = `${searchParams.get("ref") ?? ""}`.trim().toUpperCase()

  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [phone, setPhone] = useState(() => `${location.state?.phone ?? ""}`.replace(/\D/g, "").slice(0, 10))
  // Intentionally empty: a pre-selected value gets accepted without being read,
  // and the account's gender decides which services and stylists it is offered.
  const [gender, setGender] = useState("")
  const [submitting, setSubmitting] = useState(false)
  // Which control shows the work: the Google pill or the form's submit button.
  const [googleBusy, setGoogleBusy] = useState(false)
  const [attemptedAccount, setAttemptedAccount] = useState(false)
  const [attemptedPhone, setAttemptedPhone] = useState(false)

  // "details" = name, email, password (or Google). "verify" = phone + gender + SMS code.
  const [step, setStep] = useState("details")
  const [otpSent, setOtpSent] = useState(false)
  const [sendingOtp, setSendingOtp] = useState(false)
  const [otpError, setOtpError] = useState("")
  const [otp, setOtp] = useState("")
  const [otpInvalid, setOtpInvalid] = useState(false)
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [resendingEmail, setResendingEmail] = useState(false)
  const [resendWaitSeconds, setResendWaitSeconds] = useState(0)
  const [creatingAccount, setCreatingAccount] = useState(false)
  const [marketingConsent, setMarketingConsent] = useState(false)
  // null until the server has said which steps apply.
  const [authConfig, setAuthConfig] = useState(null)
  const [emailResendWait, setEmailResendWait] = useState(0)
  // Google signs the customer in with an already-verified address, so that half
  // is done before the verify step is even shown; there is also no password to
  // persist for them.
  const [isGoogleSignup, setIsGoogleSignup] = useState(false)

  const signupPhone = useMemo(() => toE164Phone(phone), [phone])
  const emailFlow = authConfig?.emailVerificationEnabled === true
  const phoneRequired = authConfig?.phoneVerificationEnabled !== false
  const finishedRef = useRef(false)
  // The OTP auto-submits on the sixth digit; a second confirm would burn one of the limited attempts.
  const verifyingRef = useRef(false)

  useEffect(() => {
    if (loading || !appUser?.role) return
    if (["ADMIN", "USER", "STAFF", "RECEPTIONIST"].includes(appUser.role)) {
      navigate(getDashboardPathByRole(appUser.role), { replace: true })
    }
  }, [appUser, loading, navigate])

  useEffect(() => {
    let cancelled = false
    getAuthConfig().then(config => {
      if (!cancelled) setAuthConfig(config)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // The wait on "Send again", so the limit is visible instead of a silent no-op.
  useEffect(() => {
    if (emailResendWait <= 0) return undefined
    const id = window.setTimeout(() => setEmailResendWait(wait => wait - 1), 1000)
    return () => window.clearTimeout(id)
  }, [emailResendWait])

  // An abandoned challenge left rendered would be reused by whatever page loads
  // next, which is the failure this module was written to prevent.
  useEffect(() => destroyRecaptcha, [])

  const passwordStrength = calculatePasswordStrength(password)

  function getPasswordStrengthColor() {
    if (passwordStrength <= 1) return "bg-destructive"
    if (passwordStrength <= 2) return "bg-warning"
    if (passwordStrength <= 3) return "bg-info"
    return "bg-success"
  }

  function getPasswordStrengthText() {
    if (!password) return ""
    if (passwordStrength <= 1) return "Weak"
    if (passwordStrength <= 2) return "Fair"
    if (passwordStrength <= 3) return "Good"
    return "Strong"
  }

  // Step 1: what is still missing, in form order.
  const missingAccount = [
    !isValidFullName(fullName) && "First and last name (letters only)",
    !EMAIL_RE.test(email.trim()) && "A valid email",
    password.length < 8 && "A password of 8+ characters",
    // Email registration asks for everything on one form; the older flow has a second step.
    emailFlow && !isValidE164Phone(signupPhone) && "A 10-digit phone number",
    emailFlow && !mapGenderToApi(gender) && "Your gender",
  ].filter(Boolean)

  // Step 2: a Google profile name that fails our name rule has to be typed here.
  const needsName = !isValidFullName(fullName)
  const missingPhoneStep = [
    needsName && "First and last name (letters only)",
    !isValidE164Phone(signupPhone) && "A 10-digit phone number",
    !mapGenderToApi(gender) && "Your gender",
  ].filter(Boolean)

  /** Live countdown on the resend button, so the wait is visible instead of only being announced after a refused tap. */
  useEffect(() => {
    if (step !== "verify" || !otpSent || phoneVerified) return undefined
    const tick = () => setResendWaitSeconds(Math.ceil(getOtpResendWaitMs("customer", signupPhone) / 1000))
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [step, otpSent, phoneVerified, signupPhone])

  /**
   * Watches for the emailed link being opened. Polls on a timer *and* on tab
   * focus: coming back to this tab is the strongest possible hint that the
   * customer just clicked it, and checking right then makes the tick appear at
   * the moment they look, rather than up to three seconds later.
   */
  useEffect(() => {
    if (step !== "verify" || emailVerified || isGoogleSignup) return undefined
    let cancelled = false
    const check = async () => {
      try {
        const verified = await refreshEmailVerified()
        if (verified && !cancelled) setEmailVerified(true)
      } catch {
        // Offline or a transient Firebase blip. The next tick retries; surfacing
        // this would put an error on screen for a step that is merely waiting.
      }
    }
    const id = window.setInterval(check, EMAIL_POLL_INTERVAL_MS)
    const onFocus = () => {
      if (document.visibilityState === "visible") void check()
    }
    window.addEventListener("visibilitychange", onFocus)
    window.addEventListener("focus", onFocus)
    void check()
    return () => {
      cancelled = true
      window.clearInterval(id)
      window.removeEventListener("visibilitychange", onFocus)
      window.removeEventListener("focus", onFocus)
    }
  }, [step, emailVerified, isGoogleSignup])

  function stashPendingSignup() {
    setPendingSignupRole("USER")
    setPendingSignupName(fullName.trim())
    setPendingSignupPhone(signupPhone)
    setPendingSignupGender(mapGenderToApi(gender))
    if (referralCode) setPendingSignupReferralCode(referralCode)
  }

  const finishSignup = useCallback(async () => {
    if (finishedRef.current) return
    finishedRef.current = true
    setCreatingAccount(true)
    try {
      // Re-stashed here so the registration always carries what is on screen now.
      stashPendingSignup()
      const appUserResult = await completeVerifiedSignup(isGoogleSignup ? undefined : password, { phoneOptional: !phoneRequired, marketingConsent })
      clearOtpVerifyGuards("customer", signupPhone)
      // Before navigating, not after: the dashboard is behind a role guard that
      // reads the *provider's* user, and this page registered the account through
      // the client directly. Landing there while the context still says "signed
      // out" bounces the customer to login seconds after creating their account.
      await refresh()
      toast.success("You're all set, welcome to Sahasra!")
      navigate(appUserResult?.role ? getDashboardPathByRole(appUserResult.role) : "/auth/login", { replace: true })
    } catch (error) {
      // Leaving the flag set would strand them on a screen with everything
      // verified and no way to retry.
      finishedRef.current = false
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setCreatingAccount(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGoogleSignup, password, signupPhone, fullName, gender, navigate, refresh, phoneRequired, marketingConsent])

  /**
   * The account is created the instant the phone (and, for email signups, the
   * emailed link) is confirmed. There is no final "create account" button: by
   * this point the customer has passed every challenge.
   */
  useEffect(() => {
    if (step !== "verify" || !phoneVerified || !emailVerified) return
    void finishSignup()
  }, [step, phoneVerified, emailVerified, finishSignup])

  /** Sends the SMS and records the send for the resend cooldown. */
  async function startPhoneVerification(e164) {
    const outcome = await sendSignupPhoneOtp(e164)
    if (outcome === "already-verified") {
      setPhoneVerified(true)
      return
    }
    recordOtpSend("customer", e164)
    setOtpSent(true)
    setOtp("")
    setOtpInvalid(false)
    toast.success("Code sent by SMS")
  }

  /** Step 1, email route: creates the sign-in and mails the confirmation link. */
  async function handleSignup(event) {
    event.preventDefault()
    setAttemptedAccount(true)
    if (missingAccount.length) return

    setSubmitting(true)
    try {
      if (emailFlow) {
        await registerWithEmail({
          name: fullName.trim(),
          email: email.trim(),
          password,
          phone: signupPhone,
          gender: mapGenderToApi(gender),
          marketingConsent,
          referralCode,
        })
        // Not a clearing of the password field for show: nothing further needs it here.
        setPassword("")
        setEmailResendWait(EMAIL_RESEND_WAIT_SECONDS)
        setStep("inbox")
        return
      }
      if (await emailExists(email)) {
        toast.error("This email is already registered. Please sign in instead.")
        return
      }
      setPendingSignupRole("USER")
      setPendingSignupName(fullName.trim())
      if (referralCode) setPendingSignupReferralCode(referralCode)
      const { resumed } = await startEmailSignup(email.trim(), password)
      setIsGoogleSignup(false)
      setEmailVerified(false)
      setPhoneVerified(false)
      setOtpSent(false)
      setStep("verify")
      if (resumed) toast.info("Picking up where you left off. We sent the email link again.")
    } catch (error) {
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  /** Step 1, Google route: nothing to type first, the phone is asked for on the next step. */
  async function handleGoogleSignup() {
    setSubmitting(true)
    setGoogleBusy(true)
    try {
      setPendingSignupRole("USER")
      if (referralCode) setPendingSignupReferralCode(referralCode)
      // Google returns a verified address, so without this the provider would see
      // a fully-formed session and try to register it before the SMS step has run.
      beginSignupSession()
      const googleUser = await signInWithGoogle()
      if (emailFlow) {
        // The public email check says nothing in this mode. The Google token itself proves who
        // this is, so ask with that: a registered customer is simply signed in.
        let existing = null
        try {
          existing = await syncSessionWithBackend()
        } catch (error) {
          if (!NO_ACCOUNT_MESSAGES.has(error instanceof Error ? error.message : "")) throw error
        }
        if (existing?.role) {
          endSignupSession()
          await refresh()
          toast.success("Welcome back", { description: "You already have an account, so we signed you in." })
          navigate(getDashboardPathByRole(existing.role), { replace: true })
          return
        }
      } else if (await emailExists(googleUser.email ?? "")) {
        await cancelPendingSignup()
        toast.error("This Google account is already registered. Please sign in instead.")
        return
      }
      setEmail(googleUser.email ?? email)
      const googleName = `${googleUser.displayName ?? ""}`.trim()
      if (!isValidFullName(fullName) && isValidFullName(googleName)) setFullName(googleName)
      setIsGoogleSignup(true)
      // Google hands back a verified address; re-challenging it would be asking
      // the customer to prove something the provider already proved.
      setEmailVerified(Boolean(googleUser.emailVerified))
      setPhoneVerified(false)
      setOtpSent(false)
      setStep("verify")
    } catch (error) {
      await cancelPendingSignup().catch(() => undefined)
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setSubmitting(false)
      setGoogleBusy(false)
    }
  }

  /** Step 2: send the SMS. Failures are shown on the page, not only in a toast that disappears. */
  async function handleSendOtp(event) {
    event?.preventDefault()
    setAttemptedPhone(true)
    if (missingPhoneStep.length) return

    setSendingOtp(true)
    setOtpError("")
    try {
      if (await phoneExists(signupPhone)) {
        setOtpError("This phone number is already registered. Sign in instead.")
        return
      }
      stashPendingSignup()
      if (!phoneRequired) {
        // Phone verification is off: the number is saved as given and stays unverified.
        await finishSignup()
        return
      }
      await startPhoneVerification(signupPhone)
    } catch (error) {
      const message = getFirebaseAuthErrorMessage(error)
      setOtpError(message)
      toast.error(message)
    } finally {
      setSendingOtp(false)
    }
  }

  /** The "check your inbox" step. Signing in only works after the link is opened. */
  async function handleResendInboxEmail() {
    if (emailResendWait > 0) return
    setResendingEmail(true)
    try {
      await resendEmailVerification(email.trim())
      setEmailResendWait(EMAIL_RESEND_WAIT_SECONDS)
      toast.success("If your address is waiting to be confirmed, a new link is on its way.")
    } catch (error) {
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setResendingEmail(false)
    }
  }

  async function handleResendSms() {
    if (resendWaitSeconds > 0) return
    setSendingOtp(true)
    setOtpError("")
    try {
      await startPhoneVerification(signupPhone)
    } catch (error) {
      const message = getFirebaseAuthErrorMessage(error)
      setOtpError(message)
      toast.error(message)
    } finally {
      setSendingOtp(false)
    }
  }

  async function handleResendEmail() {
    setResendingEmail(true)
    try {
      await resendSignupVerificationEmail()
      toast.success(`Verification email sent again to ${email}`)
    } catch (error) {
      toast.error(getFirebaseAuthErrorMessage(error))
    } finally {
      setResendingEmail(false)
    }
  }

  const handleVerifyOtp = useCallback(
    async code => {
      if (verifyingRef.current || verifyingOtp || phoneVerified) return
      verifyingRef.current = true
      setVerifyingOtp(true)
      setOtpInvalid(false)
      try {
        assertOtpVerifyNotLocked("customer", signupPhone)
        await verifySignupPhoneOtp(code)
        setPhoneVerified(true)
      } catch (error) {
        recordOtpVerifyFailure("customer", signupPhone)
        setOtpInvalid(true)
        setOtp("")
        toast.error(getFirebaseAuthErrorMessage(error))
      } finally {
        verifyingRef.current = false
        setVerifyingOtp(false)
      }
    },
    [verifyingOtp, phoneVerified, signupPhone]
  )

  /** Drops the half-finished Firebase account so the first step starts clean. */
  async function handleStartOver() {
    await cancelPendingSignup()
    destroyRecaptcha()
    finishedRef.current = false
    setStep("details")
    setOtpSent(false)
    setOtpError("")
    setOtp("")
    setOtpInvalid(false)
    setPhoneVerified(false)
    setEmailVerified(false)
    setIsGoogleSignup(false)
    setAttemptedPhone(false)
  }

  const stepIndex = step === "details" ? 0 : 1

  if (!authConfig) {
    return (
      <AuthPageShell title="Create account" sideTitle="Join Sahasra" sideDescription="Book visits online, skip the guesswork and earn rewards." sideCards={[]}>
        <div className="flex justify-center py-8">
          <BrandDots className="text-portal" />
        </div>
      </AuthPageShell>
    )
  }

  const stepTitle = { verify: phoneRequired ? "Verify your phone" : "One last step", inbox: "Check your inbox" }[step]
  const stepSubtitle = {
    details: "Book online, track your visit and earn rewards.",
    verify: "Last step, then you're in.",
    inbox: "Your account is almost ready.",
  }[step]
  const progressNote = step === "details" ? (emailFlow ? "Next, confirm your email" : "Next, verify your phone") : "Almost done"

  return (
    <AuthPageShell
      title={stepTitle ?? "Create your account"}
      subtitle={stepSubtitle}
      bottomPrompt={step === "verify" ? undefined : "Already a member?"}
      bottomLink={step === "verify" ? undefined : "/auth/login"}
      bottomLabel="Sign in"
      top={<SignupProgress current={stepIndex} note={progressNote} />}
      sideTitle="Join Sahasra"
      sideDescription="Book visits online, skip the guesswork and earn rewards."
      sideCards={[
        { icon: Star, text: GOOGLE_RATING.label },
        { icon: Gift, text: "Refer and earn" },
        { icon: Wallet, text: "Wallet credit" },
      ]}
    >

      <AnimatePresence mode="wait" initial={false}>
        {step === "inbox" ? (
          <motion.div key="inbox-step" variants={variants.fadeUp} initial="hidden" animate="show" exit="exit" className="space-y-5">
            <div className="flex flex-col items-center text-center" aria-live="polite">
              <span className="relative grid size-16 place-items-center rounded-full bg-portal/12 text-ink-primary">
                <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-portal/10 [animation-duration:2.4s] motion-reduce:hidden" />
                <EnvelopeOpen className="relative size-8" weight="duotone" aria-hidden />
              </span>
              <p className="mt-4 text-sm text-ink-neutral">We sent a confirmation link to</p>
              <p className="mt-1 font-semibold break-all">{describeEmail(email)}</p>
            </div>
            <p className="rounded-2xl surface-well px-4 py-3 text-center text-caption text-ink-neutral">
              Your account starts working once you open it. Not there in a minute? Check your spam or promotions folder.
            </p>
            <ButtonLoadingMorph variant="outline" size="lg" fullWidth onClick={handleResendInboxEmail} disabled={emailResendWait > 0 || resendingEmail}>
              <RotateCcw className="size-4" aria-hidden />
              {emailResendWait > 0 ? `Send again in ${emailResendWait}s` : resendingEmail ? "Sending…" : "Send again"}
            </ButtonLoadingMorph>
            <button
              type="button"
              onClick={() => {
                setPassword("")
                setStep("details")
              }}
              className="mx-auto flex h-11 items-center gap-1.5 text-sm font-semibold text-ink-neutral hover:text-foreground"
            >
              <Pencil className="size-4" aria-hidden /> Wrong address? Change it
            </button>
          </motion.div>
        ) : step === "verify" ? (
          <motion.div key="verify-step" variants={variants.fadeUp} initial="hidden" animate="show" exit="exit" className="space-y-4">
            {isGoogleSignup ? (
              <div className="flex items-center gap-3 rounded-2xl bg-success/10 p-4 ring-1 ring-inset ring-success/35">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white shadow-[0_0_0_1px_hsl(var(--hairline))]">
                  <GoogleLogo className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Signed in with Google</p>
                  <p className="truncate text-caption text-ink-neutral">{describeEmail(email)}</p>
                </div>
                <CheckCircle className="size-5 shrink-0 text-ink-success" weight="fill" aria-hidden />
              </div>
            ) : (
              <VerificationRow icon={Mail} label="Email" target={describeEmail(email)} verified={emailVerified}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-2 text-caption text-ink-neutral">
                    <BrandDots className="text-portal" size={5} /> Open the link we emailed you
                  </p>
                  <button
                    type="button"
                    onClick={handleResendEmail}
                    disabled={resendingEmail}
                    className="tap inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-primary hover:bg-muted disabled:text-ink-neutral"
                  >
                    <RotateCcw className="size-4" aria-hidden />
                    {resendingEmail ? "Sending…" : "Resend"}
                  </button>
                </div>
              </VerificationRow>
            )}

            {phoneVerified ? (
              <VerificationRow icon={Phone} label="Phone" target={signupPhone} verified />
            ) : (
              <form onSubmit={handleSendOtp} className="space-y-4">
                {needsName ? (
                  <FloatingLabelInput
                    label="Full name"
                    icon={User}
                    maxLength={120}
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    autoComplete="name"
                    disabled={otpSent}
                    success={isValidFullName(fullName)}
                  />
                ) : null}

                <FloatingLabelInput
                  label="Mobile number"
                  icon={Phone}
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  maxLength={10}
                  autoComplete="tel-national"
                  disabled={otpSent}
                  hint="10-digit Indian mobile number"
                  success={isValidE164Phone(signupPhone)}
                />

                <GenderChoice value={gender} onChange={setGender} disabled={otpSent} />

                {!phoneRequired ? <MarketingConsent checked={marketingConsent} onChange={setMarketingConsent} disabled={sendingOtp} /> : null}

                {!phoneRequired ? (
                  <ButtonLoadingMorph type="submit" state={sendingOtp ? "loading" : "idle"} size="lg" fullWidth loadingLabel="Creating your account…">
                    Create account <ArrowRight className="size-4" aria-hidden />
                  </ButtonLoadingMorph>
                ) : !otpSent ? (
                  <ButtonLoadingMorph type="submit" state={sendingOtp ? "loading" : "idle"} icon={ChatCircleText} size="lg" fullWidth loadingLabel="Sending code…">
                    Send code
                  </ButtonLoadingMorph>
                ) : (
                  <motion.div variants={variants.scaleIn} initial="hidden" animate="show" className="space-y-3 rounded-2xl surface-well p-4">
                    <p className="text-center text-sm text-ink-neutral">
                      Enter the 6-digit code sent to <span className="font-semibold text-foreground tabular-nums">{signupPhone}</span>
                    </p>
                    <OtpInput
                      value={otp}
                      onChange={next => {
                        setOtp(next)
                        if (otpInvalid) setOtpInvalid(false)
                      }}
                      onComplete={handleVerifyOtp}
                      disabled={verifyingOtp}
                      error={otpInvalid ? "That code didn't match" : false}
                    />
                    {verifyingOtp ? (
                      <p className="flex items-center justify-center gap-2 text-caption text-ink-neutral" aria-live="polite">
                        <BrandDots className="text-portal" size={5} /> Checking your code…
                      </p>
                    ) : null}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false)
                          setOtp("")
                          setOtpError("")
                        }}
                        className="tap inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-neutral hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="size-4" aria-hidden /> Change number
                      </button>
                      <button
                        type="button"
                        onClick={handleResendSms}
                        disabled={resendWaitSeconds > 0 || sendingOtp}
                        className="tap inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-primary tabular-nums hover:bg-muted disabled:cursor-not-allowed disabled:text-ink-neutral disabled:hover:bg-transparent"
                      >
                        <RotateCcw className="size-4" aria-hidden />
                        {resendWaitSeconds > 0 ? `Resend in ${resendWaitSeconds}s` : sendingOtp ? "Sending…" : "Resend"}
                      </button>
                    </div>
                  </motion.div>
                )}

                {otpError ? (
                  <p role="alert" className="rounded-2xl bg-destructive/10 px-3 py-2.5 text-sm text-ink-destructive">
                    {otpError}
                  </p>
                ) : null}

                {attemptedPhone && missingPhoneStep.length && !otpSent ? (
                  <ul role="alert" className="space-y-1 rounded-2xl bg-destructive/10 px-3 py-2.5 text-sm text-ink-destructive">
                    {missingPhoneStep.map(item => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </form>
            )}

            {creatingAccount ? (
              <div className="flex items-center justify-center gap-2 rounded-full bg-portal/10 px-4 py-3 text-sm font-semibold" aria-live="polite">
                <BrandDots className="text-portal" /> Creating your account…
              </div>
            ) : phoneRequired && phoneVerified && !emailVerified ? (
              <p className="text-center text-caption text-ink-neutral">Phone verified. Open the email link to finish.</p>
            ) : null}

            <button
              type="button"
              onClick={handleStartOver}
              disabled={creatingAccount}
              className="mx-auto flex h-11 items-center gap-1.5 text-sm font-semibold text-ink-neutral hover:text-foreground disabled:opacity-50"
            >
              <RotateCcw className="size-4" aria-hidden /> Wrong details? Start over
            </button>
          </motion.div>
        ) : (
          <motion.form key="details-step" variants={variants.fadeUp} initial="hidden" animate="show" exit="exit" onSubmit={handleSignup} className="space-y-4">
            {referralCode ? (
              <motion.div variants={variants.scaleIn} initial="hidden" animate="show" className="flex items-center gap-3 rounded-2xl bg-gold/10 px-4 py-3 ring-1 ring-inset ring-gold/35">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold/20 text-gold">
                  <Gift className="size-5" weight="duotone" aria-hidden />
                </span>
                <p className="text-sm">
                  Invited with <span className="font-num font-semibold tracking-[0.08em]">{referralCode}</span>. Sign up to unlock your welcome bonus.
                </p>
              </motion.div>
            ) : null}

            <div>
              <GoogleButton onClick={handleGoogleSignup} disabled={submitting && !googleBusy} busy={googleBusy} label="Sign up with Google" />
              <p className="mt-2.5 text-center text-caption text-ink-neutral">Your name and email fill in for you</p>
            </div>

            <AuthDivider label="or sign up with email" />

            <FloatingLabelInput label="Full name" icon={User} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" success={isValidFullName(fullName)} />
            <FloatingLabelInput
              label="Email"
              icon={Mail}
              type="email"
              inputMode="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              hint="We'll email a link to confirm it"
              success={EMAIL_RE.test(email.trim())}
            />
            <div>
              <FloatingLabelInput label="Password" icon={Lock} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" hint={password ? undefined : "8+ characters"} />
              {password ? (
                <div className="mt-2 flex items-center gap-2 px-1 text-caption">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full origin-left rounded-full ${getPasswordStrengthColor()} transition-transform duration-500 ease-[var(--ease-out-expo)]`}
                      style={{ transform: `scaleX(${passwordStrength / 5})` }}
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-ink-neutral">{getPasswordStrengthText()}</span>
                </div>
              ) : null}
            </div>

            {emailFlow ? (
              <>
                <FloatingLabelInput
                  label="Mobile number"
                  icon={Phone}
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  maxLength={10}
                  autoComplete="tel-national"
                  hint="10-digit Indian mobile number"
                  success={isValidE164Phone(signupPhone)}
                />
                <GenderChoice value={gender} onChange={setGender} />
                <MarketingConsent checked={marketingConsent} onChange={setMarketingConsent} />
              </>
            ) : null}

            <ButtonLoadingMorph type="submit" state={submitting && !googleBusy ? "loading" : "idle"} size="lg" fullWidth loadingLabel="Please wait…">
              {emailFlow ? "Create account" : "Continue"} <ArrowRight className="size-4" aria-hidden />
            </ButtonLoadingMorph>

            {attemptedAccount && missingAccount.length ? (
              <ul role="alert" className="space-y-1 rounded-2xl bg-destructive/10 px-3 py-2.5 text-sm text-ink-destructive">
                {missingAccount.map(item => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}

            <p className="text-center text-caption text-ink-neutral">
              <span>
                By signing up you agree to our{" "}
                {/* New tab: navigating away would lose the signup in progress. */}
                <Link to="/terms" target="_blank" rel="noopener" className="font-semibold text-ink-primary underline underline-offset-2">
                  Terms
                </Link>{" "}
                and{" "}
                <Link to="/privacy" target="_blank" rel="noopener" className="font-semibold text-ink-primary underline underline-offset-2">
                  Privacy Policy
                </Link>
                . {emailFlow ? "Next, you'll confirm your email." : "Next, you'll verify your phone."}
              </span>
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthPageShell>
  )
}
