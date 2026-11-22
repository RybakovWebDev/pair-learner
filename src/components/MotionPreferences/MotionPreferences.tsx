"use client";
import { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

// Honours the system "reduce motion" setting for every framer-motion animation: movement (position, scale, rotation,
// layout) is skipped, while fades and color changes still run.
function MotionPreferences({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion='user'>{children}</MotionConfig>;
}

export default MotionPreferences;
