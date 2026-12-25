# Defumoxan – plán dávkování

Jednoduchá webová aplikace (PWA), která z data a času první tablety dopočítá celý 25denní plán užívání přípravku **Defumoxan 1,5 mg** podle příbalového letáku, připomíná jednotlivé tablety a po dokončení kúry umí dávkování prodloužit.

**Aplikace:** <https://martinsafka.github.io/defumoxan/>

**Aplikace pro Android:** [defumoxan.apk](https://github.com/Martinsafka/defumoxan/releases/latest/download/defumoxan.apk) – připomínky přijdou, i když je aplikace zavřená ([jak ji nainstalovat](#aplikace-pro-android))

> **Neoficiální pomůcka.** Aplikace není spojena s výrobcem ani držitelem registrace přípravku a nenahrazuje příbalový leták ani radu lékaře či lékárníka. Přípravek vždy užívejte přesně podle příbalové informace nebo pokynů svého lékaře. Úplnou příbalovou informaci najdete v [databázi léků SÚKL](https://prehledy.sukl.cz/prehled_leciv.html#/leciva/0232285).

## Co umí

- **Dopočítá plán** – zadáte datum a čas první tablety a aplikace rozepíše všech 25 dní: kdy si vzít kterou tabletu, do kdy přestat kouřit a kdy kúra končí. Další dny můžete začínat v jiný čas než ten první.
- **Hlídá denní maximum** – ať nastavíte nebo změníte cokoli, během žádných 24 hodin v plánu nevyjde víc tablet, než je maximální denní dávka z letáku.
- **Připomíná tablety** – notifikací v telefonu. Na webu k tomu nabízí export do kalendáře, v aplikaci pro Android připomínky přijdou i při zavřené aplikaci (viz níže).
- **Funguje jako aplikace** – dá se přidat na plochu telefonu a běží i bez připojení.
- **Prodloužené dávkování** – po dokončení 25 dnů lze pokračovat dvěma tabletami denně po dobu 2, 3 nebo 6 měsíců. *Tohle není součástí příbalového letáku* – aplikace na to upozorňuje a doporučuje poradit se s lékařem nebo lékárníkem.
- **Každý má svůj plán** – bez registrace. Plán se ukládá jen ve vašem prohlížeči.

## Dávkování, se kterým aplikace počítá

Tabulka z příbalové informace (sp. zn. sukls323763/2025, revize 31. 10. 2025):

| Dny léčby | Doporučené dávkování | Maximální denní dávka |
| --- | --- | --- |
| 1.–3. den | 1 tableta každé 2 hodiny | 6 tablet |
| 4.–12. den | 1 tableta každé 2,5 hodiny | 5 tablet |
| 13.–16. den | 1 tableta každé 3 hodiny | 4 tablety |
| 17.–20. den | 1 tableta každých 5 hodin | 3 tablety |
| 21.–25. den | 1–2 tablety denně | do 2 tablet |

S kouřením je třeba přestat nejpozději do 5. dne léčby. Zapomenutá tableta se nenahrazuje – aplikace ji proto po uplynutí jejího času už nenabízí.

Kde leták nechává volnost (v kolik hodin den začíná, kdy si vzít druhou tabletu ve dnech 21–25), rozhoduje aplikace; všechna taková rozhodnutí jsou popsaná v [`agent_docs/dosing.md`](agent_docs/dosing.md).

## Přidání na plochu telefonu

- **Android (Chrome):** otevřete aplikaci a zvolte *Nainstalovat aplikaci* – buď tlačítkem přímo v aplikaci (Nastavení → Aplikace na ploše), nebo v nabídce prohlížeče.
- **iPhone / iPad (Safari):** tlačítko *Sdílet* → *Přidat na plochu*.

## Aplikace pro Android

Tatáž aplikace zabalená jako běžná aplikace pro Android. Umí navíc jednu věc: připomínky předá telefonu předem jako budíky, takže přijdou, **i když je aplikace zavřená** – bez serveru a bez kalendáře.

### Instalace

1. V telefonu stáhněte [defumoxan.apk](https://github.com/Martinsafka/defumoxan/releases/latest/download/defumoxan.apk). Stejný odkaz je i na webu aplikace: tlačítko **Stáhnout** v liště pod záhlavím.
2. Stažený soubor otevřete. Aplikace není v Google Play, takže se Android zeptá, jestli smí prohlížeč (nebo správce souborů) instalovat aplikace, a může upozornit, že vývojáře nezná. Povolení jde po instalaci zase vypnout.
3. Aplikaci otevřete, zadejte první tabletu a v Nastavení zapněte připomínky.
4. Tlačítkem **Zkusit za minutu** si ověřte, že připomínka přijde, i když aplikaci zavřete.

Plán z webové verze se do aplikace nepřenáší – každá má své vlastní úložiště.

### Když připomínka nepřijde

Někteří výrobci (Xiaomi, Redmi, POCO, Huawei a další) kvůli výdrži baterie ukončují aplikace na pozadí a ruší s nimi i jejich naplánované připomínky. V nastavení telefonu proto u aplikace Defumoxan zkontrolujte:

- **Automatické spuštění** (i „na pozadí“) je povolené,
- **Spořič baterie** je nastavený na *Žádné omezení*,
- **Oznámení** mají povolený zvuk, plovoucí oznámení a zamykací obrazovku.

Na telefonech Xiaomi to najdete po podržení ikony aplikace v nabídce *Informace o aplikaci*; názvy se podle verze systému mohou lišit. V přehledu spuštěných aplikací jde aplikaci navíc podržet a zamknout, aby ji telefon při úklidu nezavíral.

Co aplikace ovlivnit neumí:

- Když ji v nastavení telefonu **vynuceně zastavíte**, telefon její připomínky zahodí.
- Po **restartu telefonu** začnou připomínky chodit až po jeho prvním odemknutí. Připomínka, jejíž čas uplynul při vypnutém telefonu, už dodatečně nepřijde.

V obou případech stačí aplikaci otevřít – připomínky si naplánuje znovu.

### Aktualizace

Aplikace se sama neaktualizuje. Novou verzi stáhnete ze stejného odkazu a nainstalujete přes tu stávající; plán i záznamy o tabletách zůstanou. Kterou verzi máte, ukáže telefon v informacích o aplikaci, například „0.1.0 (513611)“ – číslo v závorce je číslo sestavení z názvu vydání.

## Připomínky – jak doopravdy fungují

**Na webu** (i po přidání na plochu) nemá aplikace žádný server, a proto vás může upozornit, **jen dokud je otevřená nebo běží na pozadí**. Když ji telefon uspí nebo ji zavřete, notifikace nepřijde, dokud ji znovu neotevřete.

Proto má web i druhou cestu: v Nastavení si stáhnete soubor **kalendáře (.ics)** se všemi zbývajícími tabletami a nahrajete ho do kalendáře v telefonu. Kalendář připomíná spolehlivě i při zavřené aplikaci. Po změně plánu je potřeba stáhnout soubor znovu.

Na iPhonu a iPadu fungují notifikace až po přidání aplikace na plochu.

**V aplikaci pro Android** si připomínky všech zbývajících tablet uloží telefon a ozve se sám; po změně plánu se přeplánují. Co je může překazit, popisuje část [Když připomínka nepřijde](#když-připomínka-nepřijde).

## Soukromí

Plán a záznamy o užitých tabletách se ukládají **pouze ve vašem prohlížeči** (`localStorage`). Nikam se neodesílají, aplikace nemá účty, server ani žádné měření návštěvnosti. Na jiném zařízení nebo v jiném prohlížeči proto svůj plán neuvidíte – a když data prohlížeče smažete, smaže se i plán.

Aplikace pro Android je ukládá do svého vlastního úložiště v telefonu, které se nezálohuje do cloudu. Odinstalováním aplikace se plán smaže.

## Vývoj

Potřebujete Node.js 24+ a [pnpm](https://pnpm.io/) 10.

```bash
pnpm install
pnpm dev        # vývojový server (bez service workeru)
pnpm check      # typy + lint + formátování + testy
pnpm build      # produkční sestavení do dist/
pnpm preview    # naservíruje dist/ – tady jde vyzkoušet offline režim, instalace a notifikace
```

Aplikace pro Android potřebuje navíc JDK 21 a Android SDK (proměnné `JAVA_HOME` a `ANDROID_HOME`):

```bash
pnpm android:sync   # sestaví web a zkopíruje ho do projektu android/
pnpm android:apk    # a k tomu testovací APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Testovací APK se v telefonu jmenuje „Defumoxan (test)“ a nainstaluje se vedle vydané aplikace, ne přes ni.

Technologie: Vite, React, TypeScript, vite-plugin-pwa (Workbox), Vitest; aplikaci pro Android balí Capacitor. Žádný backend.

Struktura:

- `src/domain/` – dávkovací tabulka, výpočet plánu, stavy tablet; čistá logika pokrytá testy
- `src/state/` – ukládaný stav a jeho změny
- `src/platform/` – notifikace, service worker, instalace; připomínky v aplikaci pro Android
- `src/ui/` – obrazovky a texty
- `android/`, `capacitor.config.ts` – obal pro Android

## Nasazení

Každý push do větve `main` spustí workflow [`deploy.yml`](.github/workflows/deploy.yml): lint, kontrola formátování, testy a sestavení. Když projdou, publikuje web na GitHub Pages a zároveň sestaví aplikaci pro Android a vydá ji jako `defumoxan.apk` v [Releases](https://github.com/Martinsafka/defumoxan/releases).

Jednorázové nastavení repozitáře: **Settings → Pages → Build and deployment → Source: GitHub Actions** a podpisový klíč pro Android.

### Podpisový klíč

Android nainstaluje novou verzi přes starou jen tehdy, když jsou obě podepsané stejným klíčem. Klíč proto není v repozitáři; workflow ho dostane z tajných proměnných repozitáře (secrets). Dokud nastavené nejsou, sestaví workflow jen testovací APK (ke stažení u daného běhu) a nic nevydá.

Jednorázově:

```bash
# 1. Vytvořte klíč (keytool je součástí JDK). Zeptá se jen na heslo, dvakrát.
#    Jméno za -dname je formalita: Android ho nekontroluje, je ale čitelné v každém vydaném APK.
keytool -genkeypair -v -keystore ~/defumoxan-release.keystore -alias defumoxan \
  -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Defumoxan"

# 2. Nahrajte klíč a jeho heslo do secrets repozitáře (na Linuxu: base64 -w0 soubor).
base64 -i ~/defumoxan-release.keystore | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD   # zeptá se na heslo
```

Obojí nastavte dřív, než pushnete: běh workflow si secrets přečte hned při spuštění. Běh, který začal dřív, je nedostane – bez klíče sestaví jen testovací APK, bez hesla skončí job `android` chybou. Stačí ho pak na stránce běhu pustit znovu (tlačítko „Re-run jobs“).

Soubor s klíčem i heslo si **uschovejte** mimo repozitář. Bez nich už nepůjde vydat aktualizace: další verzi by šlo nainstalovat jen po odinstalování té staré, tedy se ztrátou plánu.

Podepsané APK jde sestavit i ručně: s proměnnými prostředí `ANDROID_KEYSTORE_FILE` (cesta ke klíči) a `ANDROID_KEYSTORE_PASSWORD` spusťte ve složce `android/` příkaz `./gradlew assembleRelease`.

## Vývoj s AI agenty

Repozitář je připravený pro práci s kódovacími agenty (Claude Code a další):

- [`AGENTS.md`](AGENTS.md) – vstupní bod: co je to za projekt, závazná pravidla, kde co najít (`CLAUDE.md` na něj jen odkazuje)
- [`agent_docs/`](agent_docs/) – zadání, pravidla dávkování, architektura, konvence, pracovní postup a deník vývoje
- `.claude/` – hook, který agentovi připomene zapsat do deníku vývoje, co udělal a proč
