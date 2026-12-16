// Visual timings for the board, in ms. These only affect how things look: the game never waits for an animation to
// finish, so a stalled animation can't freeze it. (Game timings live in engine.ts TIMINGS. A word that leaves the board
// fades out until the engine replaces it, so that fade takes its length from the engine.)
export const FADE = {
  /** A new word button fading in and rising: a refill in endless mode, or a new round. */
  cellIn: { normal: 300, fast: 150 },
  /** Refresh, Stop or a changed setting: the buttons stay, the old words fade out... */
  labelOut: 80,
  /** ...and the new ones fade in. */
  labelIn: { normal: 140, fast: 100 },
} as const;
