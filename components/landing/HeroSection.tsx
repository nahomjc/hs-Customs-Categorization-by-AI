"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { CountryFlag } from "@/components/dashboard/CountryFlag";
import { HeroBackground } from "./HeroExtras";
import { HeroGlobeVisual } from "./HeroGlobeVisual";
import { fadeUp, staggerContainer } from "./motion";

function useIntroCleared() {
  const [cleared, setCleared] = useState(() =>
    typeof document === "undefined"
      ? false
      : document.documentElement.dataset.introLoading !== "true",
  );

  useEffect(() => {
    if (document.documentElement.dataset.introLoading !== "true") {
      setCleared(true);
      return;
    }
    const mo = new MutationObserver(() => {
      if (document.documentElement.dataset.introLoading !== "true") {
        setCleared(true);
        mo.disconnect();
      }
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-intro-loading"],
    });
    return () => mo.disconnect();
  }, []);

  return cleared;
}

export function HeroSection() {
  const reduced = useReducedMotion() ?? false;
  const introCleared = useIntroCleared();
  const play = reduced || introCleared;

  return (
    <section className="landing-dot-grid relative w-full overflow-hidden min-h-[90vh] flex flex-col -mt-[var(--landing-nav-offset)] pt-[var(--landing-nav-offset)]">
      <HeroBackground />

      <div className="relative flex-1 flex flex-col justify-center">
        <div className="landing-wrap relative z-20 w-full py-14 sm:py-16 lg:py-20 pointer-events-none">
          <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-8 lg:gap-4 xl:gap-8 items-center">
            {/* Copy — pointer-events restored so CTA stays clickable */}
            <motion.div
              className="relative z-20 text-center lg:text-left max-w-xl mx-auto lg:mx-0 pointer-events-auto"
              variants={staggerContainer}
              initial="hidden"
              animate={play ? "visible" : "hidden"}
            >
              <motion.div
                variants={fadeUp}
                className="flex justify-center lg:justify-start"
              >
                <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-gray-100/90 px-3.5 py-1.5 text-xs font-medium leading-snug text-gray-600 ring-1 ring-gray-200/80">
                  <CountryFlag
                    code="et"
                    title="Ethiopia"
                    className="h-3.5 w-[1.35rem] shrink-0 object-cover rounded-[2px] shadow-sm ring-1 ring-black/5"
                  />
                  <span className="min-w-0 text-balance">
                    AI-powered customs compliance platform
                  </span>
                </span>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                className="mt-6 text-[2.4rem] sm:text-5xl lg:text-[3.35rem] xl:text-[3.75rem] font-semibold tracking-tight text-[#0e1526] leading-[1.08]"
              >
                We&apos;re building
                <br />
                <span className="bg-gradient-to-r from-[#007bff] via-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  AI classification
                  <br />
                  for your trade.
                </span>
              </motion.h1>

              <motion.p
                variants={fadeUp}
                className="mt-6 text-base sm:text-lg text-gray-500 max-w-lg mx-auto lg:mx-0 leading-relaxed text-pretty"
              >
                An AI-powered customs compliance platform for tariff (HS)
                classification, duty estimates and document checks.
              </motion.p>

              <motion.div
                variants={fadeUp}
                className="mt-9 flex justify-center lg:justify-start"
              >
                <motion.div
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Link
                    href="/demo?source=hero"
                    className="inline-flex items-center justify-center px-7 py-3.5 rounded-full bg-gradient-to-r from-[#007bff] to-indigo-600 text-white font-semibold text-sm shadow-lg shadow-blue-500/25 hover:brightness-105 transition-[filter]"
                  >
                    Get free demo
                  </Link>
                </motion.div>
              </motion.div>
            </motion.div>

            {/* Spacer for grid on desktop — globe is absolute fill on right */}
            <div
              className="hidden lg:block min-h-[560px] xl:min-h-[640px]"
              aria-hidden
            />
          </div>
        </div>

        {/* Globe — centered on mobile; bleeds right half on desktop */}
        <motion.div
          className="relative z-10 w-full flex justify-center lg:absolute lg:inset-y-0 lg:right-0 lg:w-[58%] xl:w-[55%] lg:block pointer-events-auto bg-transparent"
          initial={reduced ? false : { opacity: 0, scale: 0.92 }}
          animate={
            play ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.92 }
          }
          transition={{
            delay: play && !reduced ? 0.18 : 0,
            duration: 1.2,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          <div className="relative mx-auto h-[360px] w-full max-w-[420px] sm:h-[440px] sm:max-w-[520px] lg:mx-0 lg:h-full lg:min-h-full lg:max-w-none lg:-mr-[8%] lg:ml-[-6%] bg-transparent">
            <HeroGlobeVisual reduced={reduced} />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
