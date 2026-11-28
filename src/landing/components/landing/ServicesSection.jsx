import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, Baby, ChevronLeft, ChevronRight, LayoutGrid, Scissors, User, UserRound } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ease, interaction, spring, stagger } from "@/components/motion/presets";
import { AnimatedTabBar } from "@/components/kit/animated-tab-bar";
import { SectionHeading } from "./section-heading";
import { LandingPhoto } from "./LandingPhoto";
import { BOOK_HREF, SERVICE_CATEGORIES } from "./landing-data";

const AUDIENCE_GROUPS = { WOMEN: ["WOMEN"], MEN: ["MEN"], UNISEX: ["WOMEN", "MEN"], BOY: ["KIDS"], GIRL: ["KIDS"], CHILDREN: ["KIDS"], KIDS: ["KIDS"] };
const AUDIENCE_TABS = [
  { value: "ALL", label: "All", icon: LayoutGrid },
  { value: "WOMEN", label: "Women", icon: UserRound },
  { value: "MEN", label: "Men", icon: User },
  { value: "KIDS", label: "Kids", icon: Baby },
];
const groupsOf = (item) => AUDIENCE_GROUPS[`${item.audience ?? ""}`.toUpperCase()] ?? [];

function ServiceCard({ item, index }) {
  const reduce = useReducedMotion();
  const Icon = item.icon;
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      whileHover={reduce ? undefined : interaction.cardHover}
      transition={{ ...spring.soft, delay: Math.min(index, 5) * stagger.base }}
      className="group relative aspect-[4/5] w-[min(76vw,20rem)] shrink-0 snap-start overflow-hidden rounded-card bg-card shadow-soft transition-shadow duration-300 hover:shadow-lift lg:w-[23rem]"
    >
      {item.image ? (
        <div className="absolute inset-0 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.06]">
          <LandingPhoto
            {...item.image}
            icon={Icon}
            sizes="(min-width: 1024px) 23rem, 76vw"
            loading="lazy"
            decoding="async"
            initial={reduce ? false : { scale: 1.3, opacity: 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 1.3, ease: ease.outExpo }}
            className="size-full object-cover"
          />
        </div>
      ) : (
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(150deg,hsl(var(--portal-accent)),hsl(var(--ink-info))_130%)]">
          <div className="grain absolute inset-0" />
          <Icon className="absolute -top-6 -right-8 size-56 rotate-12 text-white/15 transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:rotate-0" strokeWidth={1.25} />
        </div>
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[hsl(222_40%_6%/0.85)] via-[hsl(222_40%_6%/0.15)] to-transparent" />

      <span aria-hidden className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-white text-[hsl(222_45%_10%)] shadow-soft transition-transform duration-500 ease-[var(--ease-spring)] group-hover:rotate-45">
        <ArrowUpRight className="size-5" />
      </span>

      <div className="absolute inset-x-0 bottom-0 p-5 text-white">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/20">
          <Icon className="size-5" aria-hidden />
        </span>
        <h3 className="mt-3 font-display text-title font-bold">{item.title}</h3>

      </div>
      <Link to={BOOK_HREF} aria-label={`Explore services shown in ${item.title}`} className="absolute inset-0 z-raised rounded-card" />
    </motion.li>
  );
}

export default function ServicesSection({ items = SERVICE_CATEGORIES }) {
  const railRef = useRef(null);
  const reduce = useReducedMotion();
  const [tab, setTab] = useState("ALL");
  const showTabs = useMemo(() => new Set(items.flatMap(groupsOf)).size > 1, [items]);
  const shown = showTabs && tab !== "ALL" ? items.filter((item) => groupsOf(item).includes(tab)) : items;
  const move = (direction) => {
    const rail = railRef.current;
    const card = rail?.querySelector("li");
    if (card) rail.scrollBy({ left: direction * (card.getBoundingClientRect().width + 20), behavior: reduce ? "instant" : "smooth" });
  };
  const changeTab = (value) => {
    setTab(value);
    railRef.current?.scrollTo({ left: 0, behavior: "instant" });
  };

  return (
    <section id="services" aria-labelledby="services-title" className="relative">
      <div className="flex flex-col justify-center py-20 sm:py-24">
        <div className="mx-auto flex w-full max-w-[var(--content-max)] flex-col gap-6 px-[var(--gutter)] lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading id="services-title" icon={Scissors} overline="Services" title="Pick your glow-up" accent={["glow-up"]} sub="Hair, skin, spa and grooming for everyone." align="left" />
          <div className="flex gap-2">
            <button type="button" aria-label="Previous service photos" onClick={() => move(-1)} className="surface-card grid size-11 place-items-center rounded-full"><ChevronLeft className="size-5" aria-hidden /></button>
            <button type="button" aria-label="Next service photos" onClick={() => move(1)} className="surface-card grid size-11 place-items-center rounded-full"><ChevronRight className="size-5" aria-hidden /></button>
          </div>
        </div>

        {showTabs ? (
          <div className="mx-auto mt-6 w-full max-w-[var(--content-max)] px-[var(--gutter)]">
            <AnimatedTabBar items={AUDIENCE_TABS} value={tab} onChange={changeTab} label="Who it's for" />
          </div>
        ) : null}

        <div ref={railRef} className="no-scrollbar mt-8 snap-x snap-mandatory overflow-x-auto scroll-px-[var(--gutter)]" tabIndex={0} role="region" aria-label="Service photo gallery">
          <motion.ul key={tab} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="flex w-max gap-4 px-[var(--gutter)] pb-4 sm:gap-5 lg:pl-[max(var(--gutter),calc((100vw_-_var(--content-max))_/_2_+_var(--gutter)))]">
            {shown.map((item, i) => (
              <ServiceCard key={item.id} item={tab === "MEN" && item.menImage ? { ...item, image: item.menImage } : item} index={i} />
            ))}
            <li className="grid aspect-[4/5] w-[min(76vw,20rem)] shrink-0 snap-start lg:w-[23rem]">
              <Link to={BOOK_HREF} className="group flex flex-col items-center justify-center gap-4 rounded-card border-2 border-dashed border-portal/35 p-6 text-center transition-colors hover:border-portal hover:bg-portal/5">
                <span className="grid size-16 place-items-center rounded-full bg-portal text-portal-foreground shadow-glow transition-transform duration-500 ease-[var(--ease-spring)] group-hover:translate-x-1.5">
                  <ArrowRight className="size-7" aria-hidden />
                </span>
                <span className="font-display text-title font-bold">All services</span>
                <span className="text-caption text-ink-neutral">Prices &amp; times in the app</span>
              </Link>
            </li>
          </motion.ul>
        </div>
      </div>
    </section>
  );
}
