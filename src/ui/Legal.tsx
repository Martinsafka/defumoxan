import { BASE_PHASES } from '../domain/regimen'
import { LEAFLET } from './format'

/** The one-paragraph "what this app is not". Shown before the plan starts and in settings. */
export function Disclaimer() {
  return (
    <p className="disclaimer">
      Neoficiální pomůcka, která není spojena s výrobcem ani držitelem registrace přípravku.
      Nenahrazuje příbalový leták ani radu lékaře či lékárníka – přípravek vždy užívejte přesně
      podle příbalové informace nebo pokynů svého lékaře.
    </p>
  )
}

export function LeafletLink() {
  return (
    <a href={LEAFLET.url} target="_blank" rel="noopener noreferrer">
      Úplná příbalová informace v databázi SÚKL
    </a>
  )
}

/** The dosing table exactly as the package leaflet prints it. */
export function LeafletTable() {
  return (
    <div className="table-wrap">
      <table className="leaflet-table">
        <thead>
          <tr>
            <th scope="col">Dny léčby</th>
            <th scope="col">Doporučené dávkování</th>
            <th scope="col">Maximální denní dávka</th>
          </tr>
        </thead>
        <tbody>
          {BASE_PHASES.map((phase) => (
            <tr key={phase.fromDay}>
              <th scope="row">
                Od {phase.fromDay}. do {phase.toDay}. dne
              </th>
              <td>{phase.dosing}</td>
              <td>{phase.maxDaily}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
