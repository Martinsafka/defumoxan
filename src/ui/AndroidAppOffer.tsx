import { isIos } from '../platform/device'
import { isNativeApp } from '../platform/native'
import { ANDROID_APP_URL } from './format'
import { IconDownload } from './icons'

/**
 * The strip under the website's app bar: where to get the Android app. Left out in that
 * app itself, and on an iPhone or iPad, which cannot install it.
 *
 * It says what the app is able to do ("umí"), not what a given phone will let it do —
 * that, and what to check, is told in the app's own settings.
 */
export function AndroidAppOffer() {
  if (isNativeApp() || isIos()) return null
  return (
    <aside className="app-offer" aria-label="Aplikace pro Android">
      <img
        className="app-offer__logo"
        src={`${import.meta.env.BASE_URL}favicon.svg`}
        alt=""
        width="40"
        height="40"
      />
      <div className="app-offer__text">
        <p className="app-offer__title">Aplikace pro Android</p>
        <p className="app-offer__pitch">Umí připomenout tabletu, i&nbsp;když je zavřená.</p>
      </div>
      <a
        className="btn btn--primary btn--small app-offer__action"
        href={ANDROID_APP_URL}
        rel="noreferrer"
        aria-label="Stáhnout aplikaci pro Android"
      >
        <IconDownload />
        Stáhnout
      </a>
    </aside>
  )
}
