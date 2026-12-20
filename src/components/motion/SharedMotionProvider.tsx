import type { ReactNode } from "react";
import { LazyMotion, MotionConfig } from "motion/react";

const loadFeatures = () => import("./features").then(module => module.default);

/** Load animation/gesture features separately; layout/drag features are not needed. */
export function SharedMotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadFeatures} strict><MotionConfig reducedMotion="user">{children}</MotionConfig></LazyMotion>;
}
