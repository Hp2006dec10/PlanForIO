/**
 * Motion Tokens & Interaction Design Primitives
 * Conforming STRICTLY to DESIGN.md:
 * - Max interaction duration: <= 200ms
 * - Snappy ease-out curve (no bouncy or linear easing)
 * - Hardware-accelerated transforms and opacity only
 */

export const motionTokens = {
  duration: {
    fast: 0.1,    // 100ms
    normal: 0.15, // 150ms
    slow: 0.2,    // 200ms maximum
  },
  easing: {
    smooth: [0.16, 1, 0.3, 1] as [number, number, number, number], // snappy ease-out
    sharp: [0.25, 1, 0.5, 1] as [number, number, number, number],
  },
  distance: {
    sm: 4,
    md: 8,
    lg: 12,
  },
  spring: {
    // Crisp, dampened springs without bounce
    snappy: { type: 'spring' as const, stiffness: 600, damping: 40 },
    gentle: { type: 'spring' as const, stiffness: 450, damping: 35 },
  },
};
