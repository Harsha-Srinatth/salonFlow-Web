"use client";

import { ChatCircleText, Star, Storefront } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState, Rating } from "@/components/kit";
import { SkeletonList } from "@/components/motion";
import { toApiUrl } from "@/lib/api-base";
import { isPositiveTag, timeAgo } from "@/lib/feedback-tags";
import { staffApiFetch } from "@/lib/staff-auth-client";
import { cn } from "@/lib/utils";

/** The stylist's own rating, what clients mention, and their latest reviews with the salon's replies. */
export function MyReviews() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  const load = () => {
    setError(false);
    staffApiFetch(toApiUrl("/api/staff/feedback"))
      .then(async (res) => {
        if (!res.ok) throw new Error();
        setData(await res.json());
      })
      .catch(() => setError(true));
  };
  useEffect(load, []);

  if (error) return <ErrorState compact title="Couldn't load your reviews" onRetry={load} />;
  if (!data) return <SkeletonList rows={2} />;
  const { summary, reviews } = data;
  if (!summary.total) {
    return <EmptyState compact illustration="sparkle" icon={ChatCircleText} title="No reviews yet" description="Clients can rate a visit after it's completed. Their reviews of your work show up here." />;
  }
  const max = Math.max(1, ...Object.values(summary.distribution));

  return (
    <section aria-label="My reviews" className="space-y-4">
      <div className="surface-card grid gap-5 rounded-card p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="flex items-center gap-4 sm:flex-col sm:items-start sm:gap-1.5">
          <p className="font-num text-[2.75rem] leading-none font-semibold tabular-nums">{summary.averageRating.toFixed(1)}</p>
          <div>
            <Rating value={summary.averageRating} size="sm" />
            <p className="text-caption text-ink-neutral">{summary.total === 1 ? "From 1 review" : `From ${summary.total} reviews`}</p>
          </div>
        </div>
        <ul className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((n) => (
            <li key={n} className="grid grid-cols-[2rem_1fr_2rem] items-center gap-2 text-caption">
              <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums">
                {n} <Star className="size-3 text-ink-warning" weight="fill" aria-hidden />
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", n >= 4 ? "bg-gold" : n === 3 ? "bg-ink-warning/60" : "bg-destructive/70")} style={{ width: `${(summary.distribution[n] / max) * 100}%` }} />
              </span>
              <span className="text-right text-ink-neutral tabular-nums">{summary.distribution[n]}</span>
            </li>
          ))}
        </ul>
        {summary.tags.length ? (
          <div className="flex flex-wrap gap-1.5 sm:col-span-2">
            {summary.tags.map((t) => (
              <span
                key={t.tag}
                className={cn("inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-caption font-semibold", isPositiveTag(t.tag) ? "bg-success/12 text-ink-success" : "bg-destructive/10 text-ink-destructive")}
              >
                {t.tag} <span className="opacity-70 tabular-nums">{t.count}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <ul className="space-y-3">
        {reviews.map((r) => (
          <li key={r.id} className="surface-card rounded-card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate font-semibold">
                {r.customerName}
                <span className="font-normal text-ink-neutral">, {r.serviceName}</span>
              </p>
              <span className="shrink-0 text-caption text-ink-neutral">{timeAgo(r.createdAt)}</span>
            </div>
            <Rating value={r.rating} size="sm" className="mt-1" />
            {r.comment ? <p className="mt-2 text-sm leading-relaxed">{r.comment}</p> : null}
            {r.tags.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {r.tags.map((tag) => (
                  <span key={tag} className={cn("inline-flex h-7 items-center rounded-full px-2.5 text-caption font-semibold", isPositiveTag(tag) ? "bg-success/12 text-ink-success" : "bg-destructive/10 text-ink-destructive")}>
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
            {r.adminResponse ? (
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-portal/10 px-3 py-2.5 text-caption">
                <Storefront className="mt-0.5 size-4 shrink-0 text-ink-primary" weight="duotone" aria-hidden />
                <span>
                  <span className="font-semibold text-ink-primary">Salon replied: </span>
                  {r.adminResponse}
                </span>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
