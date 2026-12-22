import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Flag, ChatCircleText as MessageSquareHeart, PaperPlaneTilt as Send, Storefront } from "@phosphor-icons/react";
import { ButtonLoadingMorph, FloatingLabelInput, Rating, ResponsiveModal, useAsyncAction } from "@/components/kit";
import { haptic, spring } from "@/components/motion/presets";
import { Avatar } from "@/components/kit";
import { NEGATIVE_TAGS, POSITIVE_TAGS, isPositiveTag, timeAgo } from "@/lib/feedback-tags";
import { formatIsoDate, salonDateOf } from "@/lib/salon-date";
import { cn } from "@/lib/utils";
import { useCustomerText } from "../../portal/user-frame-context";

const MOOD = [["Tap a star to rate", "స్టార్ నొక్కి రేటింగ్ ఇవ్వండి"], ["Very poor", "చాలా బాలేదు"], ["Poor", "బాలేదు"], ["Okay", "పర్వాలేదు"], ["Good", "బాగుంది"], ["Excellent", "అద్భుతం"]];
const PROMPT = [["", ""], ["What went wrong?", "ఏం తప్పు జరిగింది?"], ["What could we do better?", "ఇంకా ఏం బాగా చేయొచ్చు?"], ["What could be better?", "ఏది ఇంకా బాగుండొచ్చు?"], ["What did you like?", "మీకు ఏం నచ్చింది?"], ["What stood out?", "ఏది బాగా నచ్చింది?"]];

function visitLine(booking) {
  if (!booking) return "";
  const day = booking.startsAt ? formatIsoDate(salonDateOf(booking.startsAt), { day: "numeric", month: "short" }) : "";
  return [booking.stylistName ? `with ${booking.stylistName}` : "", day].filter(Boolean).join(", ");
}

function Chip({ label, selected, onClick, positive }) {
  return (
    <motion.button
      type="button"
      layout
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors",
        selected
          ? positive
            ? "bg-success/15 text-ink-success ring-success/50"
            : "bg-destructive/12 text-ink-destructive ring-destructive/45"
          : "bg-card text-foreground ring-border hover:bg-muted"
      )}
    >
      {selected ? <Check className="size-4" weight="bold" aria-hidden /> : null}
      {label}
    </motion.button>
  );
}

/**
 * Rate a completed visit. Stars first; once rated, the chips that fit the rating appear (what stood
 * out, or what went wrong), then an optional comment. Low ratings offer a manager follow-up, which
 * files the review as a complaint so it reaches the right queue.
 */
export function ReviewSheet({ open, onOpenChange, booking, rating, onRating, comment, onComment, complaint, onComplaint, tags = [], onTags, onSubmit }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const { state, run } = useAsyncAction({ successMs: 700 });
  const positive = rating >= 4;
  const options = rating === 0 ? [] : positive ? POSITIVE_TAGS : NEGATIVE_TAGS;

  function pickRating(next) {
    onRating(next);
    // Keep only the chips that still fit the new rating.
    if (onTags) onTags(tags.filter((t) => (next >= 4 ? isPositiveTag(t) : !isPositiveTag(t))));
    if (next >= 3 && complaint) onComplaint(false);
  }

  function toggleTag(tag) {
    haptic("tap");
    onTags?.(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={booking?.service ?? "Your visit"}
      description={visitLine(booking) || "How was it?"}
      icon={MessageSquareHeart}
      size="sm"
      footer={
        <ButtonLoadingMorph state={state} icon={Send} fullWidth disabled={rating < 1} onClick={() => run(onSubmit)} successLabel={text("Thank you!", "ధన్యవాదాలు!")}>
          {rating < 1 ? text("Pick a rating first", "ముందు రేటింగ్ ఇవ్వండి") : text("Post review", "రివ్యూ పంపండి")}
        </ButtonLoadingMorph>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-2 rounded-2xl surface-well px-4 pt-5 pb-4">
          {booking?.stylistName ? <Avatar name={booking.stylistName} size="lg" /> : null}
          <p className="text-sm text-ink-neutral">{booking?.stylistName ? text(`How was your visit with ${booking.stylistName.split(" ")[0]}?`, `${booking.stylistName.split(" ")[0]}తో మీ విజిట్ ఎలా ఉంది?`) : text("How was your visit?", "మీ విజిట్ ఎలా ఉంది?")}</p>
          <Rating value={rating} onChange={pickRating} size="lg" label="Your rating" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={rating}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn("h-5 text-sm font-semibold", rating === 0 ? "text-ink-neutral" : positive ? "text-ink-success" : rating === 3 ? "text-ink-warning" : "text-ink-destructive")}
              aria-live="polite"
            >
              {text(...MOOD[rating])}
            </motion.p>
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {rating > 0 ? (
            <motion.div key="details" initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring.soft} className="space-y-5 overflow-hidden">
              <div>
                <p className="mb-2.5 text-sm font-semibold">{text(...PROMPT[rating])}</p>
                <motion.div layout className="flex flex-wrap gap-2">
                  {options.map((tag) => (
                    <Chip key={tag} label={tag} positive={positive} selected={tags.includes(tag)} onClick={() => toggleTag(tag)} />
                  ))}
                </motion.div>
              </div>
              <FloatingLabelInput
                as="textarea"
                label={positive ? text("Tell us more (optional)", "ఇంకా చెప్పండి (ఐచ్ఛికం)") : text("What happened? (optional)", "ఏం జరిగింది? (ఐచ్ఛికం)")}
                rows={3}
                maxLength={2000}
                value={comment}
                onChange={(e) => onComment(e.target.value)}
                hint={comment.length > 1600 ? `${comment.length}/2000` : undefined}
              />
              {rating <= 3 ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={complaint}
                  onClick={() => {
                    haptic("tap");
                    onComplaint(!complaint);
                  }}
                  className={cn("flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors", complaint ? "bg-destructive/10 ring-1 ring-inset ring-destructive/30" : "surface-well")}
                >
                  <Flag className={cn("size-5 shrink-0", complaint ? "text-ink-destructive" : "text-ink-neutral")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{text("Ask the manager to contact me", "మేనేజర్ నాకు ఫోన్ చేయాలి")}</span>
                    <span className="block text-caption text-ink-neutral">{text("Flags this as a complaint so it's handled first", "ఫిర్యాదుగా గుర్తించి ముందుగా చూస్తారు")}</span>
                  </span>
                  <span className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", complaint ? "bg-destructive" : "bg-muted-foreground/30")}>
                    <motion.span layout={!reduce} transition={spring.snappy} className={cn("size-6 rounded-full bg-white shadow-soft", complaint && "ml-auto")} />
                  </span>
                </button>
              ) : null}
              <p className="text-center text-caption text-ink-neutral">{text("Your review is shared with the salon team.", "మీ రివ్యూ సెలూన్ టీమ్‌కి చేరుతుంది.")}</p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </ResponsiveModal>
  );
}

/** A review the customer already posted, with the salon's reply when there is one. */
export function ReviewDetailSheet({ open, onOpenChange, booking, feedback }) {
  const rating = Number(feedback?.rating) || 0;
  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title="Your review" description={[booking?.service, visitLine(booking)].filter(Boolean).join(", ")} icon={MessageSquareHeart} size="sm">
      {feedback ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Rating value={rating} size="md" label="Your rating" />
            <span className="text-caption text-ink-neutral">{timeAgo(feedback.createdAt)}</span>
          </div>
          {feedback.type === "COMPLAINT" ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-1.5 text-caption font-semibold text-ink-destructive">
              <Flag className="size-3.5" aria-hidden /> Manager follow-up requested
            </p>
          ) : null}
          <div className="rounded-2xl rounded-tl-md bg-muted/70 px-4 py-3">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{feedback.comment || `You rated this visit ${rating} out of 5.`}</p>
            {feedback.tags?.length ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {feedback.tags.map((tag) => (
                  <span
                    key={tag}
                    className={cn(
                      "inline-flex h-7 items-center rounded-full px-2.5 text-caption font-semibold",
                      isPositiveTag(tag) ? "bg-success/12 text-ink-success" : "bg-destructive/10 text-ink-destructive"
                    )}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          {feedback.adminResponse ? (
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-portal/12 text-ink-primary">
                <Storefront className="size-4.5" weight="duotone" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-portal/10 px-4 py-3">
                <p className="text-caption font-semibold text-ink-primary">
                  Reply from Sahasra{feedback.respondedAt ? `, ${timeAgo(feedback.respondedAt)}` : ""}
                </p>
                <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{feedback.adminResponse}</p>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl surface-well px-4 py-3 text-caption text-ink-neutral">
              {feedback.status === "RESOLVED" ? "The salon marked this as resolved." : "The salon team has your review. Any reply will show here and in your notifications."}
            </p>
          )}
        </div>
      ) : null}
    </ResponsiveModal>
  );
}
