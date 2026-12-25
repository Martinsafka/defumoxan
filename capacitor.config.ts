import type { CapacitorConfig } from '@capacitor/cli'

// The Android app is the same web build (dist/) in a native shell. It exists for one
// reason: reminders that the system delivers while the app is closed — see
// agent_docs/architecture.md, "Android app".
const config: CapacitorConfig = {
  // Changing the id makes it a different app on the phone: no update in place, no data.
  appId: 'io.github.martinsafka.defumoxan',
  appName: 'Defumoxan',
  webDir: 'dist',
  plugins: {
    SystemBars: {
      // index.html asks for viewport-fit=cover and the styles pad with env(safe-area-inset-*).
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      // android/app/src/main/res/drawable-*/ic_stat_tablet.png, from `pnpm icons`.
      smallIcon: 'ic_stat_tablet',
      iconColor: '#0f766e',
    },
  },
}

export default config
