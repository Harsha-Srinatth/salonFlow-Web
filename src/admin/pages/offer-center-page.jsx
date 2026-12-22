"use client"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import {
  CalendarDots as CalendarClock,
  CalendarBlank as CalendarDays,
  CheckCircle as CircleCheck,
  CircleDashed,
  Copy,
  Crown,
  Eye,
  Gift,
  Hourglass,
  Stack as Layers,
  PencilSimple as Pencil,
  Percent,
  Plus,
  MagnifyingGlass as Search,
  Scissors,
  Sparkle as Sparkles,
  Tag,
  CalendarX as TimerOff,
  Trash as Trash2,
  Users,
  X,
} from "@phosphor-icons/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { AnimatedTabBar, ButtonLoadingMorph, ErrorState, IconButton, StatCard, TONE_CLASSES } from "@/components/kit"
import { interaction, spring } from "@/components/motion"
import { notify } from "@/lib/notify"
import { AdminLayout } from "../portal/admin-layout"
import { useConfirm } from "@/admin/components/confirm-dialog"
import { EmptyState } from "@/admin/components/empty-state"
import { ErrorBanner } from "@/admin/components/error-banner"
import { FilterTabs } from "@/admin/components/filter-tabs"
import { emptyForm, formFromOffer, OfferEditor, payloadFromForm, SEGMENT_META, TYPE_META } from "@/admin/components/offer-editor"
import { SkeletonCards } from "@/admin/components/skeleton"
import { SlideOver } from "@/admin/components/slide-over"
import { Switch } from "@/admin/components/switch"
import { ToneChip } from "@/admin/components/tone-chip"
import { getFirebaseIdToken } from "@/lib/auth/auth-client"
import { toApiUrl } from "@/lib/api-base"
import { formatMoney } from "@/lib/format"
import { connectAdminBookingsSocket, disconnectAdminBookingsSocket } from "@/lib/realtime/admin-bookings-socket"
import { formatIsoDate, salonDateOf } from "@/lib/salon-date"
import { cn } from "@/lib/utils"

async function authFetch(path, init) {
  const token = await getFirebaseIdToken().catch(() => null)
  const res = await fetch(toApiUrl(path), {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "Request failed")
  return data
}

const inr = (n) => formatMoney(n)
const dayLabel = (iso) => (iso && !Number.isNaN(new Date(iso).getTime()) ? formatIsoDate(salonDateOf(iso)) : "—")

// Schedule state derived here (not an API status), so it renders as a ToneChip.
const STATUS = {
  live: { label: "Live", tone: "success", icon: CircleCheck },
  scheduled: { label: "Soon", tone: "info", icon: Hourglass },
  ended: { label: "Ended", tone: "neutral", icon: TimerOff },
  off: { label: "Paused", tone: "neutral", icon: CircleDashed },
}

function statusOf(item, now) {
  if (!item.isEnabled) return "off"
  if (item.startAt && new Date(item.startAt).getTime() > now) return "scheduled"
  if (item.endAt && new Date(item.endAt).getTime() < now) return "ended"
  return "live"
}

function whenLabel(item, status) {
  if (status === "ended") return `Ended ${dayLabel(item.endAt)}`
  if (status === "scheduled") return `From ${dayLabel(item.startAt)}`
  if (item.endAt) return `Until ${dayLabel(item.endAt)}`
  return "Always on"
}

// Status pills: the default hides paused and ended offers so the list is "what customers can get".
const STATUS_FILTERS = [
  { value: "ACTIVE", label: "Live and soon", match: (s) => s === "live" || s === "scheduled" },
  { value: "LIVE", label: "Live", match: (s) => s === "live" },
  { value: "SCHEDULED", label: "Soon", match: (s) => s === "scheduled" },
  { value: "INACTIVE", label: "Paused or ended", match: (s) => s === "off" || s === "ended" },
  { value: "ALL", label: "All", match: () => true },
]

/** What the offer is worth to a customer, in rupees, in one line. */
function OfferValue({ offer }) {
  if (offer.type === "COMBO") {
    return (
      <p className="text-caption text-ink-neutral">
        {offer.savings ? (
          <>
            Saves <span className="font-semibold text-ink-success tabular-nums">{inr(offer.savings)}</span> on {offer.serviceCount} services
          </>
        ) : (
          `${offer.serviceCount} services in one price`
        )}
      </p>
    )
  }
  if (offer.type === "GLOBAL") return <p className="text-caption text-ink-neutral">On every service without a bigger offer</p>
  if (!offer.basePrice) return <p className="text-caption text-ink-neutral">Service no longer on the menu</p>
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 text-caption text-ink-neutral">
      <span className="text-sm font-semibold text-foreground tabular-nums">{inr(offer.finalPrice)}</span>
      <span className="line-through tabular-nums">{inr(offer.basePrice)}</span>
      <span>
        saves <span className="font-semibold text-ink-success tabular-nums">{inr(offer.basePrice - offer.finalPrice)}</span> a visit
      </span>
    </p>
  )
}

const TYPE_FILTERS = [{ value: "ALL", label: "All", icon: Layers }, ...Object.entries(TYPE_META).map(([value, m]) => ({ value, label: m.label, icon: m.icon }))]
const SEGMENT_OPTIONS = Object.entries(SEGMENT_META).map(([value, m]) => ({ value, label: m.label, icon: m.icon }))

const SOURCE_META = {
  MEMBERSHIP_OFFER: { icon: Crown, title: "Member offer", tone: TONE_CLASSES.plum },
  COMBO_OFFER: { icon: Gift, title: "Combo", tone: TONE_CLASSES.info },
  SERVICE_DISCOUNT: { icon: Tag, title: "Service offer", tone: TONE_CLASSES.success },
  GLOBAL_DISCOUNT: { icon: Percent, title: "Sitewide offer", tone: TONE_CLASSES.primary },
}

function OfferCard({ offer, index, busy, onOpen, onToggle, onEdit, onDelete }) {
  const reduce = useReducedMotion()
  const meta = TYPE_META[offer.type]
  const Icon = meta.icon
  const st = STATUS[offer.status]
  const seg = offer.type === "MEMBERSHIP" ? SEGMENT_META[offer.membershipSegment] : null
  return (
    <motion.article
      layout={!reduce}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      whileHover={reduce ? undefined : interaction.cardHover}
      transition={{ ...spring.soft, delay: Math.min(index, 10) * 0.04 }}
      className={cn("surface-card surface-card-hover relative flex flex-col gap-4 rounded-card p-4", (offer.status === "ended" || offer.status === "off") && "opacity-75")}
    >
      <button type="button" onClick={() => onOpen(offer)} aria-label={`${offer.title}: details`} className="card-hit" />
      <div className="pointer-events-none flex items-start justify-between gap-3">
        <span title={meta.label} className={cn("grid size-11 shrink-0 place-items-center rounded-2xl ring-1 ring-inset", meta.tone)}>
          <Icon className="size-5" aria-hidden />
          <span className="sr-only">{meta.label}</span>
        </span>
        <div className="text-right">
          <p className="font-num text-3xl leading-none font-semibold tracking-tight tabular-nums">{offer.type === "COMBO" ? inr(offer.offerPrice) : `${offer.discountPercent}%`}</p>
          <p className="mt-1 text-micro font-semibold text-ink-neutral">{offer.type === "COMBO" ? "bundle" : "off"}</p>
        </div>
      </div>

      <div className="pointer-events-none min-w-0">
        <h3 className="truncate font-display text-headline">{offer.title}</h3>
        <div className="mt-1">
          <OfferValue offer={offer} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {seg ? (
            <ToneChip tone="plum" icon={seg.icon} size="sm">
              {seg.label}
            </ToneChip>
          ) : null}
          {offer.type === "COMBO"
            ? (offer.visibleSegments ?? []).map((sg) => {
                const SegIcon = SEGMENT_META[sg]?.icon ?? Users
                return (
                  <span key={sg} title={SEGMENT_META[sg]?.label} className="grid size-6 place-items-center rounded-full bg-muted text-ink-neutral">
                    <SegIcon className="size-3.5" aria-hidden />
                    <span className="sr-only">{SEGMENT_META[sg]?.label}</span>
                  </span>
                )
              })
            : null}
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/50 pt-3">
        <div className="pointer-events-none min-w-0 space-y-1">
          <ToneChip tone={st.tone} icon={st.icon} size="sm">
            {st.label}
          </ToneChip>
          <p className="flex items-center gap-1 text-caption text-ink-neutral">
            <CalendarDays className="size-3.5" aria-hidden /> {whenLabel(offer, offer.status)}
          </p>
        </div>
        <div className="card-above flex items-center gap-1">
          <Switch checked={offer.isEnabled} onChange={() => onToggle(offer)} disabled={busy} label={offer.isEnabled ? `Pause ${offer.title}` : `Resume ${offer.title}`} />
          <IconButton icon={Pencil} label={`Edit ${offer.title}`} disabled={busy} onClick={() => onEdit(offer)} />
          <IconButton icon={Trash2} label={`Delete ${offer.title}`} disabled={busy} className="text-ink-destructive" onClick={() => onDelete(offer)} />
        </div>
      </div>
    </motion.article>
  )
}

function PreviewCard({ item, index }) {
  const src = SOURCE_META[`${item.source ?? ""}`.toUpperCase()]
  const Icon = src?.icon ?? Tag
  const discounted = Number(item.finalPrice) < Number(item.originalPrice)
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ ...spring.soft, delay: Math.min(index, 10) * 0.03 }} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border/60 bg-card p-3 shadow-soft">
      <span title={src?.title ?? "No offer"} className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset", src?.tone ?? TONE_CLASSES.neutral)}>
        <Icon className="size-[18px]" aria-hidden />
        <span className="sr-only">{src?.title ?? "No offer"}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{item.serviceName}</p>
        <p className="flex items-baseline gap-2 text-sm">
          <span className="font-bold tabular-nums">{inr(item.finalPrice)}</span>
          {discounted ? <span className="text-caption text-ink-neutral line-through tabular-nums">{inr(item.originalPrice)}</span> : null}
        </p>
      </div>
      {discounted ? (
        <ToneChip tone="success" size="sm">
          −{Math.round(item.appliedPercent)}%
        </ToneChip>
      ) : null}
    </motion.div>
  )
}


const DAY_MS = 86_400_000

/** Where the offer is in its run: a bar from start to end with "ends in n days". */
function ScheduleBar({ offer, now }) {
  const start = offer.startAt ? new Date(offer.startAt).getTime() : null
  const end = offer.endAt ? new Date(offer.endAt).getTime() : null
  let pct = null
  let note = "Runs until you turn it off"
  if (offer.status === "off") note = "Paused. Customers don't see it."
  else if (offer.status === "scheduled" && start) note = `Starts in ${Math.max(1, Math.ceil((start - now) / DAY_MS))} days`
  else if (offer.status === "ended") note = "This offer has ended"
  else if (end) {
    const left = Math.max(0, Math.ceil((end - now) / DAY_MS))
    note = left <= 1 ? "Ends today" : `Ends in ${left} days`
    if (start && end > start) pct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
  }
  return (
    <div className="rounded-2xl surface-well p-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">{note}</span>
        <ToneChip tone={STATUS[offer.status].tone} icon={STATUS[offer.status].icon} size="sm">
          {STATUS[offer.status].label}
        </ToneChip>
      </div>
      {pct != null ? (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Time elapsed">
          <motion.div className="h-full rounded-full bg-portal" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={spring.soft} />
        </div>
      ) : null}
      <div className="mt-2 flex justify-between text-caption text-ink-neutral">
        <span>{start ? `From ${dayLabel(offer.startAt)}` : "Started right away"}</span>
        <span>{end ? `Until ${dayLabel(offer.endAt)}` : "No end date"}</span>
      </div>
    </div>
  )
}

function PriceRow({ name, base, final, sub }) {
  const discounted = Number(final) < Number(base)
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-ink-neutral">
        <Scissors className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        {sub ? <span className="block text-caption text-ink-neutral">{sub}</span> : null}
      </span>
      <span className="text-right text-sm tabular-nums">
        <span className="block font-semibold">{inr(final)}</span>
        {discounted ? <span className="block text-caption text-ink-neutral line-through">{inr(base)}</span> : null}
      </span>
    </li>
  )
}

/** Everything about one offer in one place, with the same actions as the card. */
function OfferDetail({ offer, now, services, servicesById, busy, onClose, onToggle, onEdit, onDuplicate, onDelete }) {
  if (!offer) return null
  const meta = TYPE_META[offer.type]
  const pct = Number(offer.discountPercent ?? 0)
  const priced = (svc) => Math.round(Number(svc?.basePrice ?? 0) * (1 - pct / 100))
  let rows = []
  let footnote = ""
  if (offer.type === "COMBO") {
    rows = (offer.serviceIds ?? []).map((id) => servicesById.get(id)).filter(Boolean).map((svc) => ({ id: svc.id, name: svc.name, base: svc.basePrice, final: svc.basePrice }))
  } else if (offer.type === "GLOBAL") {
    const list = [...services].sort((a, b) => Number(b.basePrice ?? 0) - Number(a.basePrice ?? 0))
    rows = list.slice(0, 6).map((svc) => ({ id: svc.id, name: svc.name, base: svc.basePrice, final: priced(svc) }))
    footnote = services.length > 6 ? `And ${services.length - 6} more services. A service's own offer wins if it's bigger.` : "A service's own offer wins if it's bigger."
  } else {
    const svc = servicesById.get(offer.serviceId)
    if (svc) rows = [{ id: svc.id, name: svc.name, base: svc.basePrice, final: priced(svc), sub: svc.category ? `${svc.category}`.toLowerCase().replace(/^./, (c) => c.toUpperCase()) : "" }]
  }
  const comboActual = offer.type === "COMBO" ? rows.reduce((sum, r) => sum + Number(r.base ?? 0), 0) : 0
  const comboPct = comboActual ? Math.round((1 - Number(offer.offerPrice ?? 0) / comboActual) * 100) : 0
  const audience =
    offer.type === "MEMBERSHIP"
      ? [offer.membershipSegment]
      : offer.type === "COMBO"
        ? offer.visibleSegments ?? []
        : ["FREE", "BASIC", "PREMIUM"]
  const Icon = meta.icon
  return (
    <SlideOver
      open
      onOpenChange={(open) => !open && onClose()}
      title={offer.title}
      description={`${meta.label} offer`}
      icon={Icon}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <label className="mr-auto flex items-center gap-2.5 text-sm font-semibold">
            <Switch checked={offer.isEnabled} onChange={() => onToggle(offer)} disabled={busy} label={offer.isEnabled ? "Pause offer" : "Resume offer"} />
            {offer.isEnabled ? "On" : "Paused"}
          </label>
          <IconButton icon={Trash2} label="Delete" disabled={busy} className="text-ink-destructive" onClick={() => onDelete(offer)} />
          {offer.type === "COMBO" ? (
            <ButtonLoadingMorph variant="outline" icon={Copy} onClick={() => onDuplicate(offer)} disabled={busy}>
              Duplicate
            </ButtonLoadingMorph>
          ) : null}
          <ButtonLoadingMorph icon={Pencil} onClick={() => onEdit(offer)} disabled={busy}>
            Edit
          </ButtonLoadingMorph>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="surface-lacquer relative overflow-hidden rounded-card p-5">
          <p className="text-sm opacity-80">{offer.type === "COMBO" ? "Bundle price" : "Discount"}</p>
          <p className="mt-1 font-num text-[2.75rem] leading-none font-semibold tabular-nums">{offer.type === "COMBO" ? inr(offer.offerPrice) : `${pct}% off`}</p>
          {offer.type === "COMBO" && comboActual ? (
            <p className="mt-2 text-sm opacity-90">
              <span className="line-through opacity-70">{inr(comboActual)}</span> booked separately, saves {inr(Math.max(0, comboActual - Number(offer.offerPrice ?? 0)))}
              {comboPct > 0 ? ` (${comboPct}%)` : ""}
            </p>
          ) : (
            <p className="mt-2 text-sm opacity-90">{meta.short}</p>
          )}
          {offer.description ? <p className="mt-3 max-w-prose text-sm opacity-90">{offer.description}</p> : null}
        </div>

        <ScheduleBar offer={offer} now={now} />

        <section>
          <h3 className="section-title">Who sees it</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {audience.map((sg) => {
              const m = SEGMENT_META[sg]
              if (!m) return null
              return (
                <ToneChip key={sg} tone={offer.type === "MEMBERSHIP" ? "plum" : "neutral"} icon={m.icon} size="sm">
                  {sg === "FREE" ? "Customers without a plan" : `${m.label} members`}
                </ToneChip>
              )
            })}
          </div>
        </section>

        <section>
          <h3 className="section-title">{offer.type === "COMBO" ? `Included services (${rows.length})` : offer.type === "GLOBAL" ? "Prices customers see" : "Price customers see"}</h3>
          {rows.length ? (
            <ul className="mt-1 divide-y divide-border/60">
              {rows.map((r) => (
                <PriceRow key={r.id} name={r.name} base={r.base} final={r.final} sub={r.sub} />
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-neutral">The service for this offer is no longer on the menu.</p>
          )}
          {footnote ? <p className="mt-2 text-caption text-ink-neutral">{footnote}</p> : null}
        </section>
      </div>
    </SlideOver>
  )
}

export default function OfferCenterPage() {
  const { ask, confirmSheet } = useConfirm()
  const [params, setParams] = useSearchParams()
  const [center, setCenter] = useState({ services: [], serviceDiscounts: [], membershipDiscounts: [], combos: [], dashboard: {}, globalDiscount: null })
  const [preview, setPreview] = useState({ segment: "FREE", services: [], combos: [] })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [tab, setTab] = useState("offers")
  const [typeFilter, setTypeFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ACTIVE")
  const [editor, setEditor] = useState({ open: false, form: null })
  const [busy, setBusy] = useState(false)
  const [detailKey, setDetailKey] = useState(null) // "TYPE-id" of the offer open in the detail panel
  const [previewSearch, setPreviewSearch] = useState("")
  const [onlyDiscounted, setOnlyDiscounted] = useState(true)
  const previewSegmentRef = useRef("FREE")
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const reloadAll = useCallback(async (segment = previewSegmentRef.current || "FREE") => {
    try {
      const [centerData, previewData] = await Promise.all([authFetch("/api/admin/offers/center"), authFetch(`/api/admin/offers/preview?membershipSegment=${segment}`)])
      setCenter(centerData)
      setPreview(previewData)
      setLoadError("")
    } catch (error) {
      setLoadError(error.message ?? "Could not load offers")
      throw error
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    previewSegmentRef.current = preview.segment || "FREE"
  }, [preview.segment])

  useEffect(() => {
    reloadAll("FREE").catch(() => {})
    void getFirebaseIdToken()
      .catch(() => null)
      .then((token) =>
        connectAdminBookingsSocket({
          token,
          onOfferUpdated: (payload) => {
            const segment = previewSegmentRef.current || "FREE"
            if (payload?.center) setCenter(payload.center)
            if (payload?.previews?.[segment]) {
              setPreview(payload.previews[segment])
              return
            }
            reloadAll(segment).catch(() => {})
          },
        })
      )
    return () => disconnectAdminBookingsSocket()
  }, [reloadAll])

  // ?new=1 (dashboard, ⌘K, FAB) opens the type picker.
  useEffect(() => {
    if (!params.get("new")) return
    setEditor({ open: true, form: null })
    setParams((p) => {
      p.delete("new")
      return p
    }, { replace: true })
  }, [params, setParams])

  const servicesById = useMemo(() => new Map((center.services ?? []).map((s) => [s.id, s])), [center.services])

  const offers = useMemo(() => {
    const out = []
    const g = center.globalDiscount
    if (g) out.push({ ...g, type: "GLOBAL", title: "All services" })
    // Per-service offers carry the price before and after, so cards can say what a visit saves.
    const priced = (d, type) => {
      const basePrice = Number(servicesById.get(d.serviceId)?.basePrice ?? 0)
      const finalPrice = Math.round(basePrice * (1 - Number(d.discountPercent ?? 0) / 100))
      return { ...d, type, title: servicesById.get(d.serviceId)?.name ?? "Service", basePrice, finalPrice }
    }
    for (const d of center.serviceDiscounts ?? []) out.push(priced(d, "SERVICE"))
    for (const d of center.membershipDiscounts ?? []) out.push(priced(d, "MEMBERSHIP"))
    for (const c of center.combos ?? []) {
      const actual = (c.serviceIds ?? []).reduce((sum, id) => sum + Number(servicesById.get(id)?.basePrice ?? 0), 0)
      out.push({ ...c, type: "COMBO", title: c.name, serviceCount: (c.serviceIds ?? []).length, savings: Math.max(0, actual - Number(c.offerPrice ?? 0)) })
    }
    return out.map((o) => ({ ...o, status: statusOf(o, now) }))
  }, [center, servicesById, now])

  const statusCounts = useMemo(() => {
    const c = { live: 0, scheduled: 0, off: 0, ended: 0 }
    for (const o of offers) c[o.status] += 1
    return c
  }, [offers])

  const statusOptions = useMemo(() => {
    const ofType = offers.filter((o) => typeFilter === "ALL" || o.type === typeFilter)
    return STATUS_FILTERS.map((f) => ({ value: f.value, label: f.label, count: ofType.filter((o) => f.match(o.status)).length || undefined }))
  }, [offers, typeFilter])

  const visibleOffers = useMemo(() => {
    const rank = { live: 0, scheduled: 1, off: 2, ended: 3 }
    const match = (STATUS_FILTERS.find((f) => f.value === statusFilter) ?? STATUS_FILTERS[0]).match
    return offers.filter((o) => (typeFilter === "ALL" || o.type === typeFilter) && match(o.status)).sort((a, b) => rank[a.status] - rank[b.status])
  }, [offers, typeFilter, statusFilter])

  const showStatus = (value) => {
    setTab("offers")
    setStatusFilter(value)
  }

  /* ---- actions ---- */
  async function saveOffer(form) {
    const payload = payloadFromForm(form)
    if (form.id) {
      await authFetch(`/api/admin/offers/${form.type}/${form.id}`, { method: "PATCH", body: JSON.stringify(payload) })
      notify.success("Offer updated")
    } else {
      const path = { GLOBAL: "global", SERVICE: "service", MEMBERSHIP: "membership", COMBO: "combos" }[form.type]
      const data = await authFetch(`/api/admin/offers/${path}`, { method: "POST", body: JSON.stringify(payload) })
      if (data.warning) notify.warning(data.warning)
      notify.success("Offer created")
    }
    await reloadAll().catch(() => {})
  }

  // Pausing is one tap and always comes with Undo; deleting needs a slide.
  async function toggleOffer(offer, { undoable = true } = {}) {
    setBusy(true)
    try {
      const form = { ...formFromOffer(offer.type, offer), isEnabled: !offer.isEnabled }
      await authFetch(`/api/admin/offers/${offer.type}/${offer.id}`, { method: "PATCH", body: JSON.stringify(payloadFromForm(form)) })
      if (form.isEnabled) notify.success(`${offer.title} is on`)
      else
        notify.success(`${offer.title} paused`, {
          description: "Customers stop seeing it right away.",
          action: undoable ? { label: "Undo", onClick: () => void toggleOffer({ ...offer, isEnabled: false }, { undoable: false }) } : undefined,
        })
      await reloadAll().catch(() => {})
    } catch (error) {
      notify.error(error.message ?? "Could not update offer")
    } finally {
      setBusy(false)
    }
  }

  function deleteOffer(offer) {
    ask({
      title: `Delete "${offer.title}"?`,
      description: "Customers stop seeing it right away.",
      confirmLabel: "Slide to delete",
      action: async () => {
        try {
          await authFetch(`/api/admin/offers/${offer.type}/${offer.id}`, { method: "DELETE" })
          notify.success("Offer deleted")
          await reloadAll().catch(() => {})
        } catch (error) {
          notify.error(error.message ?? "Could not delete offer")
          throw error
        }
      },
    })
  }

  const openNew = (type) => setEditor({ open: true, form: type ? emptyForm(type) : null })
  const openEdit = (offer) => {
    setDetailKey(null)
    setEditor({ open: true, form: formFromOffer(offer.type, offer) })
  }
  // A copy starts switched off so it never goes live by accident.
  const duplicateOffer = (offer) => {
    setDetailKey(null)
    const form = formFromOffer(offer.type, offer)
    setEditor({ open: true, form: { ...form, id: undefined, name: `${form.name} (copy)`, isEnabled: false } })
  }
  const detailOffer = detailKey ? offers.find((o) => `${o.type}-${o.id}` === detailKey) ?? null : null

  async function changeSegment(segment) {
    try {
      setPreview(await authFetch(`/api/admin/offers/preview?membershipSegment=${segment}`))
    } catch (error) {
      notify.error(error.message ?? "Could not load preview")
    }
  }

  /* ---- preview data ---- */
  const previewServices = useMemo(() => {
    const q = previewSearch.trim().toLowerCase()
    return (preview.services ?? []).filter((s) => (!onlyDiscounted || Number(s.finalPrice) < Number(s.originalPrice)) && (!q || `${s.serviceName ?? ""}`.toLowerCase().includes(q)))
  }, [preview.services, previewSearch, onlyDiscounted])
  const previewCombos = useMemo(
    () =>
      (center.combos ?? [])
        .filter((c) => c.isActiveNow && (c.visibleSegments ?? []).includes(preview.segment))
        .map((c) => {
          const actual = (c.serviceIds ?? []).reduce((sum, id) => sum + Number(servicesById.get(id)?.basePrice ?? 0), 0)
          return { ...c, actual, savings: Math.max(0, actual - Number(c.offerPrice ?? 0)) }
        }),
    [center.combos, preview.segment, servicesById]
  )

  const d = center.dashboard ?? {}
  const firstLoad = loading && !offers.length

  return (
    <AdminLayout
      pageTitle="Offers"
      description="Discounts, combos, member prices"
      actions={
        <ButtonLoadingMorph icon={Plus} onClick={() => openNew(null)}>
          New offer
        </ButtonLoadingMorph>
      }
    >
      <div className="space-y-5">
        <ErrorBanner message={offers.length ? loadError : ""} onRetry={() => reloadAll()} />

        {/* Tap a number to see those offers. */}
        <div className="stat-strip grid-cols-2 lg:grid-cols-4">
          <StatCard icon={CircleCheck} label="Live now" value={statusCounts.live} tone="success" loading={firstLoad && !loadError} onClick={() => showStatus("LIVE")} />
          <StatCard icon={Hourglass} label="Starting soon" value={statusCounts.scheduled} tone="info" loading={firstLoad && !loadError} onClick={() => showStatus("SCHEDULED")} />
          <StatCard icon={CalendarClock} label="Ending in 3 days" value={d.expiringSoon ?? 0} tone={d.expiringSoon ? "warning" : "neutral"} loading={firstLoad && !loadError} onClick={() => showStatus("LIVE")} />
          <StatCard icon={TimerOff} label="Paused or ended" value={statusCounts.off + statusCounts.ended} tone="neutral" loading={firstLoad && !loadError} onClick={() => showStatus("INACTIVE")} />
        </div>

        <AnimatedTabBar
          label="View"
          items={[
            { value: "offers", label: "Offers", icon: Sparkles },
            { value: "preview", label: "Customer view", icon: Eye },
          ]}
          value={tab}
          onChange={setTab}
        />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft} className="space-y-4">
            {tab === "offers" ? (
              <>
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                  <FilterTabs label="Offer status" options={statusOptions} value={statusFilter} onChange={setStatusFilter} className="min-w-0" />
                  <FilterTabs label="Offer type" options={TYPE_FILTERS} value={typeFilter} onChange={setTypeFilter} className="min-w-0" />
                </div>

                {loadError && !offers.length ? (
                  <ErrorState title="Couldn't load offers" description={loadError} onRetry={() => reloadAll()} />
                ) : firstLoad ? (
                  <SkeletonCards count={3} />
                ) : !visibleOffers.length ? (
                  <EmptyState illustration="gift" title="No offers here" description={offers.length ? "Try another status or type." : "Create a discount or combo."} actionLabel="New offer" actionIcon={Plus} onAction={() => openNew(null)} />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <AnimatePresence mode="popLayout">
                      {visibleOffers.map((offer, index) => (
                        <OfferCard
                          key={`${offer.type}-${offer.id}`}
                          offer={offer}
                          index={index}
                          busy={busy}
                          onOpen={(o) => setDetailKey(`${o.type}-${o.id}`)}
                          onToggle={toggleOffer}
                          onEdit={openEdit}
                          onDelete={deleteOffer}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <FilterTabs label="Customer type" options={SEGMENT_OPTIONS} value={preview.segment} onChange={(v) => void changeSegment(v)} />
                  <label className="relative block min-w-0 flex-1 sm:max-w-xs">
                    <span className="sr-only">Search services</span>
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
                    <input value={previewSearch} onChange={(e) => setPreviewSearch(e.target.value)} placeholder="Search" className="h-11 w-full rounded-control bg-card pr-10 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
                    {previewSearch ? (
                      <button type="button" aria-label="Clear search" onClick={() => setPreviewSearch("")} className="tap absolute top-1/2 right-3 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-muted">
                        <X className="size-3.5" weight="bold" aria-hidden />
                      </button>
                    ) : null}
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-semibold">
                    <Switch checked={onlyDiscounted} onChange={setOnlyDiscounted} label="Only discounted services" />
                    <Percent className="size-4 text-ink-neutral" aria-hidden /> Discounted
                  </label>
                </div>

                <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-ink-neutral" aria-label="Which offer wins, first to last">
                  {Object.entries(SOURCE_META).map(([key, m], i) => (
                    <li key={key} className="flex items-center gap-1.5">
                      <span className={cn("grid size-6 place-items-center rounded-lg ring-1 ring-inset", m.tone)}>
                        <m.icon className="size-3.5" aria-hidden />
                      </span>
                      {m.title}
                      {i < 3 ? <span aria-hidden>›</span> : null}
                    </li>
                  ))}
                </ol>

                {previewCombos.length ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {previewCombos.map((c) => (
                      <motion.button
                        type="button"
                        key={c.id}
                        onClick={() => setDetailKey(`COMBO-${c.id}`)}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={spring.soft}
                        className="rounded-card border border-info/30 bg-info/8 p-4 text-left shadow-soft transition-shadow hover:shadow-lift"
                      >
                        <div className="flex items-center gap-2">
                          <span className={cn("grid size-9 place-items-center rounded-xl ring-1 ring-inset", TONE_CLASSES.info)}>
                            <Gift className="size-[18px]" aria-hidden />
                          </span>
                          <p className="truncate font-display font-semibold">{c.name}</p>
                        </div>
                        <p className="mt-3 flex items-baseline gap-2">
                          <span className="font-num text-2xl font-semibold tabular-nums">{inr(c.offerPrice)}</span>
                          <span className="text-sm text-ink-neutral line-through tabular-nums">{inr(c.actual)}</span>
                          {c.savings ? (
                            <ToneChip tone="success" size="sm" className="ml-auto">
                              −{inr(c.savings)}
                            </ToneChip>
                          ) : null}
                        </p>
                      </motion.button>
                    ))}
                  </div>
                ) : null}

                {!previewServices.length && !previewCombos.length ? (
                  <EmptyState compact illustration="search" title="Nothing to show" description="No services match." />
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    <AnimatePresence mode="popLayout">
                      {previewServices.map((item, i) => (
                        <PreviewCard key={item.serviceId} item={item} index={i} />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <OfferDetail
        offer={detailOffer}
        now={now}
        services={center.services ?? []}
        servicesById={servicesById}
        busy={busy}
        onClose={() => setDetailKey(null)}
        onToggle={toggleOffer}
        onEdit={openEdit}
        onDuplicate={duplicateOffer}
        onDelete={(o) => {
          setDetailKey(null)
          deleteOffer(o)
        }}
      />
      <OfferEditor open={editor.open} onOpenChange={(open) => setEditor((e) => ({ ...e, open }))} services={center.services ?? []} initial={editor.form} existingGlobal={center.globalDiscount} onSubmit={saveOffer} />
      {confirmSheet}
    </AdminLayout>
  )
}
