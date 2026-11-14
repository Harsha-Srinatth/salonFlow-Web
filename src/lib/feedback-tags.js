/**
 * "What stood out" chips on a review. Must match FEEDBACK_TAGS in bn/src/feedback/service.js
 * (the server drops anything else). Positive ones are offered for 4-5 stars, the rest for 1-3.
 */
export const POSITIVE_TAGS = ["Great result", "Friendly stylist", "On time", "Clean salon", "Relaxing", "Good value"]
export const NEGATIVE_TAGS = ["Long wait", "Rushed", "Not what I asked for", "Cleanliness", "Pricing", "Staff attitude"]
const POSITIVE = new Set(POSITIVE_TAGS)

export const isPositiveTag = (tag) => POSITIVE.has(tag)

/** Ready replies for the admin composer, picked by how the visit went. `{name}` is the first name. */
export const REPLY_TEMPLATES = {
  positive: [
    { label: "Thank you", text: "Thank you so much, {name}! We're delighted you enjoyed your visit and can't wait to see you again." },
    { label: "Team shout-out", text: "Thanks {name}! We've passed your kind words on to the team. See you next time." },
  ],
  neutral: [
    { label: "Thanks, we'll improve", text: "Thanks for the honest feedback, {name}. We're looking at how to make your next visit even better." },
  ],
  negative: [
    { label: "Apologise", text: "We're sorry your visit didn't go as it should have, {name}. This isn't the standard we aim for." },
    { label: "Invite to call", text: "Sorry about this, {name}. Our manager would like to make it right. Please call us or reply here and we'll set up your next visit." },
  ],
}

export function templatesFor(rating) {
  if (rating >= 4) return REPLY_TEMPLATES.positive
  if (rating === 3) return REPLY_TEMPLATES.neutral
  return REPLY_TEMPLATES.negative
}

/** "2h ago", "3d ago", else a short date. */
export function timeAgo(value) {
  const t = new Date(value).getTime()
  if (!Number.isFinite(t)) return ""
  const mins = Math.round((Date.now() - t) / 60000)
  if (mins < 1) return "Just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: days > 300 ? "numeric" : undefined })
}
