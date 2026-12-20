import { useReducedMotion, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";

/** Reveal once on entry; no timers, looping effects or layout animation. */
export function RevealSection({ children, ...props }: HTMLMotionProps<"section">) {
  const reducedMotion = useReducedMotion();
  return <m.section {...props} initial={reducedMotion ? false : { opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: reducedMotion ? 0 : 0.28, ease: "easeOut" }}>{children}</m.section>;
}
