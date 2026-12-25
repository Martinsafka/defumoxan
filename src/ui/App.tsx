import { useEffect, useMemo, useState } from 'react'
import { buildSchedule, type Plan } from '../domain/schedule'
import { snapshot } from '../domain/status'
import type { AppState } from '../state/app-state'
import { store, useAppState } from '../state/store'
import { AndroidAppOffer } from './AndroidAppOffer'
import { PlanView } from './PlanView'
import { SettingsView } from './SettingsView'
import { SetupView } from './SetupView'
import { TabBar, type Tab } from './TabBar'
import { TodayView } from './TodayView'
import { useNow } from './use-now'

export function App() {
  const state = useAppState()
  const hasPlan = state.plan !== null

  // Starting or deleting a plan swaps the whole screen; show the new one from its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [hasPlan])

  return (
    <div className="app">
      <header className="app-bar">
        <h1>Defumoxan</h1>
        <span>plán dávkování</span>
      </header>
      {!store.isPersistent() && (
        <p className="banner" role="alert">
          Prohlížeč nedovoluje ukládat data (anonymní režim?). Plán se po zavření stránky ztratí.
        </p>
      )}
      <AndroidAppOffer />
      {state.plan ? <Planned state={state} plan={state.plan} /> : <SetupView />}
    </div>
  )
}

/** The app once a plan exists: three tabs over one snapshot of "now". */
function Planned({ state, plan }: { state: AppState; plan: Plan }) {
  const [tab, setTab] = useState<Tab>('today')
  const now = useNow()

  // Each tab starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  const schedule = useMemo(() => buildSchedule(plan), [plan])
  const snap = useMemo(
    () => snapshot(plan, schedule, state.taken, now),
    [plan, schedule, state.taken, now],
  )

  return (
    <>
      <main className="content">
        {tab === 'today' && (
          <TodayView
            plan={plan}
            snap={snap}
            now={now}
            remindersEnabled={state.remindersEnabled}
            installHintDismissed={state.installHintDismissed}
          />
        )}
        {tab === 'plan' && <PlanView plan={plan} snap={snap} />}
        {tab === 'settings' && (
          <SettingsView
            plan={plan}
            snap={snap}
            taken={state.taken}
            now={now}
            remindersEnabled={state.remindersEnabled}
          />
        )}
      </main>
      <TabBar tab={tab} onChange={setTab} />
    </>
  )
}
