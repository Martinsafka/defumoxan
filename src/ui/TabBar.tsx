import type { ComponentType } from 'react'
import { IconCalendar, IconClock, IconSliders } from './icons'

export type Tab = 'today' | 'plan' | 'settings'

const TABS: readonly { id: Tab; label: string; Icon: ComponentType }[] = [
  { id: 'today', label: 'Dnes', Icon: IconClock },
  { id: 'plan', label: 'Plán', Icon: IconCalendar },
  { id: 'settings', label: 'Nastavení', Icon: IconSliders },
]

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="tab-bar" aria-label="Hlavní navigace">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className="tab"
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
