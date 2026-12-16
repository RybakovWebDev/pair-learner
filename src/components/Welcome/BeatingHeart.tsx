"use client";
import { ReactNode, useState } from "react";
import { Heart } from "react-feather";

import styles from "./Welcome.module.css";

/** A heart with text beside it. It beats once when the mouse comes over them, or when they're tapped. */
function BeatingHeart({ children }: { children: ReactNode }) {
  const [isBeating, setIsBeating] = useState(false);

  return (
    <div
      onPointerEnter={(e) => e.pointerType === "mouse" && setIsBeating(true)}
      onClick={() => setIsBeating(true)}
      onAnimationEnd={() => setIsBeating(false)}
    >
      <Heart
        size={48}
        fill='var(--color-control)'
        color='var(--color-control)'
        className={styles.heart}
        data-beats={isBeating || undefined}
        aria-hidden='true'
      />
      {children}
    </div>
  );
}

export default BeatingHeart;
