// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import { FlagSelectionQuestion } from './FlagSelectionQuestion'
import { CORRECTION_FEEDBACK_DURATION_MS } from './WorldCountriesAnswerFeedback'

it('reports prompt-local latency for a selection and a reveal, and cancels replaced feedback', () => {
  vi.useFakeTimers()
  const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
  const country = countries.find(candidate => candidate.id === 'NO')!
  const countriesById = new Map(countries.map(candidate => [candidate.id, candidate]))
  const onAnswer = vi.fn()
  const onFeedbackComplete = vi.fn()
  const mount = document.createElement('div')
  document.body.append(mount)
  const root = createRoot(mount)
  const render = (key: string) => act(() => root.render(
    <FlagSelectionQuestion key={key} country={country} options={['NO', 'SE']} countriesById={countriesById}
      cueId="flag-cue" revealButtonClass="" onAnswer={onAnswer} onFeedbackComplete={onFeedbackComplete} />,
  ))
  const buttons = () => mount.querySelectorAll('button')

  try {
    render('first')
    clock.mockReturnValue(275)
    act(() => {
      buttons()[0]!.click()
      buttons()[1]!.click()
    })
    expect(onAnswer.mock.calls).toEqual([[{ kind: 'selected', selectedCountryId: 'NO', correct: true, latencyMs: 175 }]])

    render('second')
    act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS))
    expect(onFeedbackComplete).not.toHaveBeenCalled()
    clock.mockReturnValue(500)
    act(() => buttons()[2]!.click())
    expect(onAnswer).toHaveBeenLastCalledWith({ kind: 'revealed', correct: false, latencyMs: 225 })
    act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS))
    expect(onFeedbackComplete).toHaveBeenCalledTimes(1)
  } finally {
    act(() => root.unmount())
    mount.remove()
    clock.mockRestore()
    vi.useRealTimers()
  }
})
