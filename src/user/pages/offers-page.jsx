"use client";
import { ArrowRight, Crown, Gift, Percent, ArrowsClockwise as RefreshCw, Sparkle } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { EmptyState, ErrorState, IconButton, PullToRefresh } from "@/components/kit";
import { SkeletonCard } from "@/components/motion/skeleton-shimmer";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/lib/format";
import { useBookService } from "@/components/kit-extra/user-perks-book";
import { applyCustomerComboOffer, clearCustomerComboOffer, fetchCustomerOffers } from "@/store/customer-bookings-slice";
import { useCustomerText } from "../portal/user-frame-context";
import { UserLayout } from "../portal/user-layout";
import { SectionHeading } from "../components/section-heading";
import { ComboCard, DealCard, GlobalDiscountCard } from "../components/offer-cards";

export default function UserOffersPage() {
  const text = useCustomerText();
  const { appUser } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { offers, offersLoading, bookingForm } = useSelector((state) => state.customerBookings);
  const isUser = appUser?.role === "USER";

  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const result = await dispatch(fetchCustomerOffers());
    setFailed(fetchCustomerOffers.rejected.match(result));
  }, [dispatch]);
  useEffect(() => {
    if (isUser) void load();
  }, [isUser, load]);

  const bookService = useBookService();
  function onBookDeal(offer) {
    bookService(offer.serviceId, {
      title: text(`${offer.serviceName} added`, `${offer.serviceName} యాడ్ అయింది`),
      description: text("The offer price is applied. Pick a time.", "ఆఫర్ ధర వర్తిస్తుంది. టైమ్ ఎంచుకోండి."),
    });
  }

  function onApplyCombo(combo) {
    dispatch(applyCustomerComboOffer(combo));
    notify.success(text("Combo applied", "కాంబో వర్తించింది"), { description: text("Pick a time to finish booking.", "బుకింగ్ పూర్తి చేయడానికి టైమ్ ఎంచుకోండి.") });
    navigate("/user-dashboard/appointments");
  }

  const globalDiscount = offers?.globalDiscount ?? null;
  const byDiscount = (list) => [...list].sort((a, b) => Number(b.discountPercent ?? 0) - Number(a.discountPercent ?? 0));
  const serviceOffers = byDiscount(offers?.serviceOffers ?? []);
  const membershipOffers = byDiscount(offers?.membershipOffers ?? []);
  const combos = offers?.combos ?? [];
  const bestSaving = Math.max(
    0,
    ...[...serviceOffers, ...membershipOffers].map((o) => Number(o.originalPrice ?? 0) - Number(o.finalPrice ?? 0)),
    ...combos.map((c) => Number(c.savings ?? Number(c.actualPrice ?? 0) - Number(c.offerPrice ?? 0)))
  );
  const hasAny = Boolean(globalDiscount) || serviceOffers.length || membershipOffers.length || combos.length;
  const bookCta = (
    <Link to="/user-dashboard/appointments" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft">
      {text("Book a visit", "బుక్ చేయండి")} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );

  return (
    <UserLayout pageTitle="Offers" subtitle="Deals, combos and member prices" actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void load()} />}>
      <PullToRefresh onRefresh={load}>
        {offersLoading && !offers ? (
          <div className="grid gap-4 md:grid-cols-2" aria-label="Loading offers">
            {Array.from({ length: 4 }, (_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : failed && !offers ? (
          <ErrorState title="Couldn't load offers" onRetry={load} />
        ) : !hasAny ? (
          <EmptyState illustration="gift" title={text("No offers right now", "ఇప్పుడు ఆఫర్లు లేవు")} description={text("New deals show up here first.", "కొత్త ఆఫర్లు ముందుగా ఇక్కడే కనిపిస్తాయి.")} action={bookCta} className="surface-card" />
        ) : (
          <Stagger className="space-y-8">
            {bestSaving > 0 ? (
              <StaggerItem>
                <p className="surface-well inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold">
                  <Sparkle className="size-4 shrink-0 text-portal" aria-hidden />
                  <span>
                    {text("Save up to", "ఈరోజు")} <span className="tabular-nums text-ink-success">{formatMoney(bestSaving)}</span> {text("today. Tap a deal to book it.", "వరకు ఆదా. ఆఫర్ నొక్కి బుక్ చేయండి.")}
                  </span>
                </p>
              </StaggerItem>
            ) : null}
            {globalDiscount ? (
              <StaggerItem>
                <GlobalDiscountCard hero discount={globalDiscount} action={<Link to="/user-dashboard/appointments" className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full bg-white px-6 text-sm font-semibold text-[hsl(var(--lacquer-base))]">{text("Book now", "ఇప్పుడే బుక్")} <ArrowRight className="size-4" aria-hidden /></Link>} />
              </StaggerItem>
            ) : null}
            {combos.length ? (
              <StaggerItem as="section">
                <SectionHeading icon={Gift} title={text("Combo offers", "కాంబో ఆఫర్లు")} />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {combos.map((combo) => (
                    <ComboCard key={combo.id} combo={combo} applied={bookingForm.comboId === combo.id} onApply={onApplyCombo} onClear={() => dispatch(clearCustomerComboOffer())} />
                  ))}
                </div>
              </StaggerItem>
            ) : null}
            {membershipOffers.length ? (
              <StaggerItem as="section">
                <SectionHeading icon={Crown} title={text("Member offers", "మెంబర్లకు ఆఫర్లు")} to="/user-dashboard/membership" linkLabel={text("See plans", "ప్లాన్లు చూడండి")} />
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {membershipOffers.map((offer) => (
                    <DealCard key={offer.id} offer={offer} member onClick={() => onBookDeal(offer)} />
                  ))}
                </div>
              </StaggerItem>
            ) : null}
            {serviceOffers.length ? (
              <StaggerItem as="section">
                <SectionHeading icon={Percent} title={text("Service offers", "సర్వీస్ ఆఫర్లు")} />
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {serviceOffers.map((offer) => (
                    <DealCard key={offer.id} offer={offer} onClick={() => onBookDeal(offer)} />
                  ))}
                </div>
              </StaggerItem>
            ) : null}
          </Stagger>
        )}
      </PullToRefresh>
    </UserLayout>
  );
}
