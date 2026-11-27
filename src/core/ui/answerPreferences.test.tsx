// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MultipleChoice } from './MultipleChoice'
import { useAnswerMode } from './useAnswerMode'

function AnswerModeToggle() {
  const { mode, toggle } = useAnswerMode()
  return <button onClick={toggle}>{mode}</button>
}

describe('standalone answer preferences', () => {
  let mount: HTMLDivElement
  let root: Root

  beforeEach(() => {
    mount = document.createElement('div')
    document.body.append(mount)
    root = createRoot(mount)
  })

  afterEach(() => {
    act(() => root.unmount())
    mount.remove()
    localStorage.clear()
  })

  function clickButton(text: string) {
    const button = Array.from(mount.querySelectorAll('button')).find(button => button.textContent === text)
    expect(button).toBeDefined()
    act(() => button!.click())
  }

  it('defaults and toggles answer mode using its own key', () => {
    localStorage.setItem('major-answer-mode', 'typing')
    act(() => root.render(<AnswerModeToggle />))
    expect(mount.textContent).toBe('multiple-choice')

    clickButton('multiple-choice')
    expect(localStorage.getItem('world-countries-answer-mode')).toBe('typing')
    act(() => root.render(<AnswerModeToggle key="remount" />))
    expect(mount.textContent).toBe('typing')

    clickButton('typing')
    expect(localStorage.getItem('world-countries-answer-mode')).toBe('multiple-choice')
    expect(localStorage.getItem('major-answer-mode')).toBe('typing')
  })

  it('stores the multiple-choice visibility preference independently of Memo', () => {
    localStorage.setItem('major-hide-options', 'true')
    act(() => root.render(
      <MultipleChoice options={['Norway', 'Denmark']} correctAnswer="Norway" onAnswer={() => {}} answered={null} />
    ))

    clickButton('Hide options to think')
    expect(localStorage.getItem('world-countries-hide-options')).toBe('true')
    expect(mount.textContent).not.toContain('Norway')
    expect(mount.textContent).not.toContain('Denmark')

    clickButton('Always show options')
    expect(mount.textContent).toContain('Norway')
    expect(mount.textContent).toContain('Denmark')
    expect(localStorage.getItem('world-countries-hide-options')).toBe('false')
    expect(localStorage.getItem('major-hide-options')).toBe('true')
  })
})
