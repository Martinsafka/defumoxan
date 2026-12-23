import { useState } from 'react'
import {
  BASE_COURSE_DAYS,
  EXTENSION_DOSING,
  EXTENSION_MONTH_OPTIONS,
  type ExtensionMonths,
} from '../domain/regimen'
import { actions } from '../state/actions'
import { months } from './format'

/** Shown wherever extended dosing is offered or described — it is not leaflet dosing. */
export function ExtensionCaveat() {
  return (
    <p className="small muted">
      Prodloužené užívání není součástí příbalového letáku – ten počítá s {BASE_COURSE_DAYS} dny
      léčby. Poraďte se o něm se svým lékařem nebo lékárníkem.
    </p>
  )
}

export function MonthsPicker({
  value,
  onChange,
}: {
  value: ExtensionMonths | null
  onChange: (months: ExtensionMonths) => void
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Délka prodloužení">
      {EXTENSION_MONTH_OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          className="segment"
          onClick={() => onChange(option)}
        >
          {months(option)}
        </button>
      ))}
    </div>
  )
}

/** Offer shown once the base course has reached its last tablet. */
export function ExtensionOffer() {
  const [choice, setChoice] = useState<ExtensionMonths | null>(null)
  return (
    <section className="card card--accent">
      <h2>Prodloužit dávkování?</h2>
      <p>
        Po {BASE_COURSE_DAYS}denní kúře můžete pokračovat dávkou <strong>{EXTENSION_DOSING}</strong>
        . Na jak dlouho?
      </p>
      <MonthsPicker value={choice} onChange={setChoice} />
      <button
        type="button"
        className="btn btn--primary"
        disabled={choice === null}
        onClick={() => {
          if (choice !== null) actions.extendPlan(choice)
        }}
      >
        {choice === null ? 'Vyberte délku' : `Prodloužit o ${months(choice)}`}
      </button>
      <ExtensionCaveat />
    </section>
  )
}
