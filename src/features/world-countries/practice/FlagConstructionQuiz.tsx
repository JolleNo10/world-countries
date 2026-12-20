import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WorldCountriesAnswerFeedback, type WorldCountriesAnswerFeedbackResult } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { CountryFlag } from '@/features/world-countries/ui/CountryFlag'
import { FLAG_COLOURS, FLAG_OUTLINES, type FlagColour, type FlagOutline } from './flagConstructionCatalog'
import { loadFlagRaster, renderFlagPixels, type FlagRaster } from './flagConstructionPixels'
import type { FlagConstructionRun, FlagConstructionTarget } from './flagConstructionRun'
import { QuizResultsFrame } from './QuizResultsFrame'
import { getQuizContinueLabel, QuizSessionFrame } from './QuizSessionFrame'

const buttonClass = 'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 hover:border-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 aria-disabled:opacity-60'

interface Draft {
  outlineFound: boolean
  guessedColours: readonly FlagColour[]
  missed: boolean
  revealed: boolean
  feedback: WorldCountriesAnswerFeedbackResult | null
}

const initialDraft: Draft = { outlineFound: false, guessedColours: [], missed: false, revealed: false, feedback: null }
type RasterState = { status: 'loading' | 'error' } | { status: 'ready'; raster: FlagRaster }

export function FlagConstructionQuestion({ challengeLabel, target, scope, position, total, correctCount, onAdvance, onExit }: {
  challengeLabel: string
  target: FlagConstructionTarget
  scope: string
  position: number
  total: number
  correctCount: number
  onAdvance: (correct: boolean) => void
  onExit: () => void
}) {
  const [draft, setDraft] = useState(initialDraft)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [rasterState, setRasterState] = useState<RasterState>({ status: 'loading' })
  const { outline, colours, samples } = target.definition
  const found = new Set(draft.guessedColours.filter(colour => colours.includes(colour)))
  const complete = found.size === colours.length
  const resolved = draft.revealed || complete
  const correct = complete && !draft.missed
  const firstColour = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus()
  }, [])

  useEffect(() => {
    if (!draft.outlineFound || resolved) return
    let cancelled = false
    loadFlagRaster(target.url, samples).then(
      raster => { if (!cancelled) setRasterState({ status: 'ready', raster }) },
      () => { if (!cancelled) setRasterState({ status: 'error' }) },
    )
    return () => { cancelled = true }
  }, [draft.outlineFound, loadAttempt, resolved, samples, target.url])

  useEffect(() => {
    if (rasterState.status === 'ready') firstColour.current?.focus()
  }, [rasterState.status])

  function chooseOutline(choice: FlagOutline) {
    setDraft(current => {
      if (current.outlineFound || current.revealed) return current
      return choice === outline
        ? { ...current, outlineFound: true, feedback: { outcome: 'exact', canonicalAnswer: 'Outline found. Now find the colours.', message: null } }
        : { ...current, missed: true, feedback: { outcome: 'incorrect', canonicalAnswer: '', message: FLAG_OUTLINES[choice] + ' is not the right outline.' } }
    })
  }

  function guessColour(colour: FlagColour) {
    setDraft(current => {
      if (current.revealed || current.guessedColours.includes(colour) ||
        colours.every(candidate => current.guessedColours.includes(candidate))) return current
      const present = colours.includes(colour)
      return {
        ...current,
        guessedColours: [...current.guessedColours, colour],
        missed: current.missed || !present,
        feedback: {
          outcome: present ? 'exact' : 'incorrect',
          canonicalAnswer: FLAG_COLOURS[colour].label + ' is on the flag.',
          message: present ? null : FLAG_COLOURS[colour].label + ' is not on the flag.',
        },
      }
    })
  }

  const description = FLAG_OUTLINES[outline] + ' · ' + colours.map(colour => FLAG_COLOURS[colour].label).join(', ')
  const feedback: WorldCountriesAnswerFeedbackResult | null = resolved
    ? {
      outcome: correct ? 'exact' : complete ? 'incorrect' : 'revealed',
      canonicalAnswer: description,
      message: complete ? 'Completed with a miss. ' + description : null,
    }
    : draft.feedback
  const renderFeedback = feedback && (
    <WorldCountriesAnswerFeedback result={feedback} inline allowFuzzySpellingPractice={false}
      continueLabel={resolved ? getQuizContinueLabel(position, total) : undefined}
      onContinue={resolved ? () => onAdvance(correct) : undefined} />
  )

  return (
    <QuizSessionFrame challenge={challengeLabel} scope={scope} position={position} total={total}
      completed={position - 1 + Number(resolved)} correct={correctCount + Number(resolved && correct)}
      scoringRule="Find the outline and every colour without wrong guesses or revealing the flag to earn a correct answer."
      onExit={onExit}>
      <h1 ref={heading} tabIndex={-1} id="flag-construction-country" className="text-center text-3xl font-bold text-zinc-100">{target.name}</h1>
      {(resolved || !draft.outlineFound || rasterState.status !== 'ready') && renderFeedback}
      {resolved ? (
        <div className="space-y-4 rounded-xl border border-zinc-800 p-4 text-center">
          <CountryFlag countryId={target.id} alt={target.name + ' flag'} className="h-48 w-full" />
        </div>
      ) : !draft.outlineFound ? (
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-3 text-sm font-semibold text-zinc-200">Choose the flag’s outline</legend>
          {(Object.keys(FLAG_OUTLINES) as FlagOutline[]).map(choice => (
            <button key={choice} type="button" className={buttonClass} onClick={() => chooseOutline(choice)}>
              <span aria-hidden="true" className="grid h-14 place-items-center">
                <span className={choice === 'rectangle' ? 'h-7 w-12 bg-slate-500' : 'size-9 bg-slate-500'}
                  style={choice === 'pennant' ? { clipPath: 'polygon(0 0, 100% 53%, 52% 53%, 100% 100%, 0 100%)' } : undefined} />
              </span>
              {FLAG_OUTLINES[choice]}
            </button>
          ))}
        </fieldset>
      ) : rasterState.status === 'ready' ? (
        <>
          <FlagPreview raster={rasterState.raster} colours={colours} found={found} />
          {renderFeedback}
          <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <legend className="mb-3 text-sm font-semibold text-zinc-200">Which colours are on the flag?</legend>
            {(Object.keys(FLAG_COLOURS) as FlagColour[]).map((colour, index) => {
              const guessed = draft.guessedColours.includes(colour)
              return (
                <button key={colour} ref={index === 0 ? firstColour : undefined} type="button" className={buttonClass + ' flex items-center gap-2 text-left'}
                  aria-disabled={guessed} onClick={() => guessColour(colour)}>
                  <span className="size-4 shrink-0 rounded-full border border-zinc-500" aria-hidden="true" style={{ backgroundColor: FLAG_COLOURS[colour].swatch }} />
                  {FLAG_COLOURS[colour].label}
                  {guessed && <span className="ml-auto text-xs">{found.has(colour) ? 'Found' : 'Miss'}</span>}
                </button>
              )
            })}
          </fieldset>
        </>
      ) : (
        <div className="space-y-3 rounded-xl border border-zinc-800 p-4">
          {rasterState.status === 'error' ? <>
            <p role="alert" className="text-sm text-amber-300">The flag preview could not load.</p>
            <button type="button" autoFocus className={buttonClass} onClick={() => {
              setRasterState({ status: 'loading' })
              setLoadAttempt(attempt => attempt + 1)
            }}>Retry loading</button>
          </> : <p role="status" className="text-sm text-zinc-300">Loading flag preview…</p>}
        </div>
      )}
      {!resolved && (!draft.outlineFound || rasterState.status === 'ready') && (
        <button type="button" className={buttonClass} onClick={() => setDraft(current => ({ ...current, revealed: true }))}>Reveal flag</button>
      )}
    </QuizSessionFrame>
  )
}

function FlagPreview({ raster, colours, found }: {
  raster: FlagRaster
  colours: readonly FlagColour[]
  found: ReadonlySet<FlagColour>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const output = context.createImageData(raster.width, raster.height)
    renderFlagPixels(raster.pixels, raster.labels, colours, found, output.data)
    context.putImageData(output, 0, 0)
  }, [colours, found, raster])
  return <canvas ref={canvas} width={raster.width} height={raster.height} role="img"
    aria-label={found.size ? 'Flag preview showing ' + [...found].map(colour => FLAG_COLOURS[colour].label).join(', ') : 'Uncoloured flag outline'}
    className="mx-auto block h-auto"
    style={{ width: 'min(100%, ' + Math.round(224 * raster.width / raster.height) + 'px)' }} />
}

export function FlagConstructionResults({ challengeLabel, run, answers, onRetryMissed, onNewQuiz, onChangeSetup }: {
  challengeLabel: string
  run: FlagConstructionRun
  answers: readonly boolean[]
  onRetryMissed: () => void
  onNewQuiz: () => void
  onChangeSetup: () => void
}) {
  const missed = run.targets.filter((_, index) => !answers[index])
  return (
    <QuizResultsFrame challenge={challengeLabel} scope={run.scopeLabel} correct={run.targets.length - missed.length} total={run.targets.length}
      onRetryMissed={onRetryMissed} onNewQuiz={onNewQuiz} onChangeSetup={onChangeSetup}>
      {missed.length > 0 && <section aria-labelledby="flag-construction-missed">
        <h2 id="flag-construction-missed" className="mb-2 font-semibold text-zinc-200">Missed flags</h2>
        <ul className="space-y-2">
          {missed.map(target => <li key={target.id} className="flex gap-3 rounded-lg border border-zinc-800 p-3 text-sm text-zinc-300">
            <CountryFlag countryId={target.id} alt="" className="h-6 w-10 shrink-0" />
            <span>{target.name} · {FLAG_OUTLINES[target.definition.outline]} · {target.definition.colours.map(colour => FLAG_COLOURS[colour].label).join(', ')}</span>
          </li>)}
        </ul>
      </section>}
    </QuizResultsFrame>
  )
}
