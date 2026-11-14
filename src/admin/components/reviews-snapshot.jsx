"use client";
import { ArrowRight, ChatCircleText as MessageSquareHeart, Star } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Rating } from "@/components/kit";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { Panel } from "@/admin/components/panel";
import { apiJson } from "@/lib/api-json";
import { timeAgo } from "@/lib/feedback-tags";

/**
 * Dashboard panel: overall rating, how many reviews wait for a reply, the latest three. Each review
 * opens straight into its detail on the Feedback page (?open=<id>).
 */
export function ReviewsSnapshot() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiJson("/api/admin/feedback?limit=3", { auth: true })
      .then((res) => !cancelled && setData(res))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return null;
  const summary = data?.summary;
  const items = data?.feedback ?? [];
  const avg = Number(summary?.averageRating) || 0;

  return (
    <Panel
      title="Reviews"
      icon={MessageSquareHeart}
      subtitle={!data ? "Loading…" : summary?.total ? `${summary.total} in total` : "None yet"}
      action={
        <Link to="/admin-dashboard/feedback" className="tap inline-flex items-center gap-1 text-caption font-semibold text-portal hover:underline">
          All <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
      bodyClassName="p-2"
    >
      {summary?.total ? (
        <>
          <div className="flex items-center gap-3 px-3 pt-2 pb-3">
            <span className="font-num text-[2rem] leading-none font-semibold tabular-nums">{avg.toFixed(1)}</span>
            <div className="min-w-0 flex-1">
              <Rating value={avg} size="sm" />
              <p className="text-caption text-ink-neutral">Average rating</p>
            </div>
            {summary.unrepliedCount ? (
              <Link to="/admin-dashboard/feedback" className="inline-flex h-9 items-center rounded-full bg-portal/10 px-3 text-caption font-semibold text-ink-primary hover:bg-portal/15">
                {summary.unrepliedCount} need a reply
              </Link>
            ) : null}
          </div>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <Link to={`/admin-dashboard/feedback?open=${encodeURIComponent(item.id)}`} className="flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-muted/60">
                  <AvatarBadge name={item.customerName} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{item.customerName}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold tabular-nums">
                        <Star className="size-3.5 text-ink-warning" weight="fill" aria-hidden />
                        {item.rating}
                      </span>
                    </span>
                    <span className="line-clamp-1 text-caption text-ink-neutral">{item.comment || item.serviceName || "Rated without a comment"}</span>
                    <span className="text-micro text-ink-neutral">{timeAgo(item.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : data ? (
        <p className="px-3 py-3 text-sm text-ink-neutral">Clients can rate a visit once it's completed. New reviews show up here.</p>
      ) : (
        <div className="space-y-2 p-2">
          <div className="h-10 animate-pulse rounded-2xl bg-muted" />
          <div className="h-10 animate-pulse rounded-2xl bg-muted" />
        </div>
      )}
    </Panel>
  );
}
