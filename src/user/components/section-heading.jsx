import { CaretRight as ChevronRight } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Section title row: a Besley name, an optional one-line note, and an optional "See all" link or
 * trailing node. `icon` is accepted for older call sites and drawn small beside the title.
 */
export function SectionHeading({ icon: Icon, title, note, to, linkLabel = "See all", trailing, className, as: Tag = "h2" }) {
  return (
    <div className={cn("mb-3 flex items-end gap-3", className)}>
      <div className="min-w-0 flex-1">
        <Tag className="section-title flex items-center gap-2 truncate">
          {Icon ? <Icon className="size-[18px] shrink-0 text-portal" aria-hidden /> : null}
          <span className="truncate">{title}</span>
        </Tag>
        {note ? <p className="mt-0.5 truncate text-caption text-ink-neutral">{note}</p> : null}
      </div>
      {trailing}
      {to ? (
        <Link to={to} className="tap -mr-2 inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full px-3 text-caption font-semibold text-portal transition-colors hover:bg-portal/10">
          {linkLabel} <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
