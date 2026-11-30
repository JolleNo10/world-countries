// Active per-session round scheduler defaults. Effective thresholds and other
// feature policy are supplied by the caller; this module owns the shared scheduler
// defaults and their batch-relative values.

// Graded mastery: 0 unlearned, 1 learning, 2 mastered, 3 confirmed.
export const MASTERY_MAX_LEVEL = 3
export const MASTERED_LEVEL = 2 // level at/above which a question counts as mastered

// Need weight by mastery level at the baseline unmastered-focus setting (0.5).
// A deliberately moderate advantage (not 10:1) so the last unmastered item isn't
// hammered. Scaled by the user's "unmastered focus" setting in makeRoundConfig.
export const ROUND_NEED_BASE: [number, number, number, number] = [2.0, 1.5, 1.0, 0.7]
export const ROUND_NEED_UNSEEN = 2.2 // an unseen (timesSeen 0) question's need weight at baseline

// Target review interval per mastery level, as a fraction of batch size. Doubles
// as the spacing (in questions) required to advance out of that level.
export const ROUND_INTERVAL_FACTORS = [0.0, 0.25, 0.75, 1.5]
export const ROUND_INTERVAL_MIN = 2
export const ROUND_INTERVAL_MAX = 75

// Hard anti-repeat window as a fraction of batch size (clamped 1..5).
export const ROUND_MIN_GAP_FACTOR = 0.15
export const ROUND_MIN_GAP_MIN = 1
export const ROUND_MIN_GAP_MAX = 5

// A wrong answer halves the question's target interval (floored at the minimum).
export const ROUND_INCORRECT_INTERVAL_FACTOR = 0.5
