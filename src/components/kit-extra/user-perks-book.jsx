import { useCallback } from "react";
import { useDispatch, useStore } from "react-redux";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { spring } from "@/components/motion/presets";
import { setCustomerBookingField } from "@/store/customer-bookings-slice";

const BOOK_PATH = "/user-dashboard/appointments";

/**
 * One tap from a perk (offer, voucher) into booking: adds the service to the customer's cart
 * (appends, never replaces, no duplicates) through the existing `setCustomerBookingField` action,
 * confirms with `notify`, then opens Book. A service already in the cart is left alone so a picked
 * time or stylist isn't reset.
 * @returns {(serviceId?: string, opts?: { title?: string, description?: string }) => void}
 */
export function useBookService() {
  const dispatch = useDispatch();
  const store = useStore();
  const navigate = useNavigate();
  return useCallback(
    (serviceId, { title, description } = {}) => {
      if (serviceId) {
        const current = store.getState()?.customerBookings?.bookingForm?.serviceIds ?? [];
        if (!current.includes(serviceId)) dispatch(setCustomerBookingField({ field: "serviceIds", value: [...current, serviceId] }));
        if (title) notify.success(title, description ? { description } : undefined);
      }
      navigate(BOOK_PATH);
    },
    [dispatch, navigate, store]
  );
}

/**
 * "How it works" in three short steps: a numbered icon medallion, a title and one line.
 * Rows on phones, three columns from `sm`.
 * @param {{ steps: { icon: any, title: string, note?: string }[], className?: string }} props
 */
export function UserPerksSteps({ steps, className }) {
  const reduce = useReducedMotion();
  return (
    <ol className={cn("grid gap-3 sm:grid-cols-3", className)}>
      {steps.map(({ icon: Icon, title, note }, i) => (
        <motion.li
          key={title}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ ...spring.soft, delay: reduce ? 0 : i * 0.08 }}
          className="surface-well flex items-center gap-3 rounded-2xl p-3 sm:flex-col sm:items-start sm:p-4"
        >
          <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-portal/12 text-portal">
            <Icon className="size-5" aria-hidden />
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-portal text-micro font-bold text-portal-foreground tabular-nums">{i + 1}</span>
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold leading-snug">{title}</span>
            {note ? <span className="block text-caption text-ink-neutral">{note}</span> : null}
          </span>
        </motion.li>
      ))}
    </ol>
  );
}
