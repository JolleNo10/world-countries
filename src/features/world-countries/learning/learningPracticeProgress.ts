import {
  schedulerLearningProgress,
  type SchedulerLearningSession,
} from './schedulerLearningSession'

export interface LearningPracticeProgress {
  pct: number
  atTarget: number
  total: number
}

export function deriveLearningPracticeProgress(
  session: SchedulerLearningSession,
): LearningPracticeProgress | null {
  const progress = schedulerLearningProgress(session)
  if (progress.total === 0) return null
  return {
    pct: progress.pct,
    atTarget: progress.mastered,
    total: progress.total,
  }
}
