# Defumoxan – plán dávkování

Jednoduchá webová aplikace (PWA), která z data a času první tablety dopočítá celý 25denní plán užívání přípravku **Defumoxan 1,5 mg** podle příbalového letáku, připomíná jednotlivé tablety a po dokončení kúry umí dávkování prodloužit.

**Aplikace:** <https://martinsafka.github.io/defumoxan/>

> **Neoficiální pomůcka.** Aplikace není spojena s výrobcem ani držitelem registrace přípravku a nenahrazuje příbalový leták ani radu lékaře či lékárníka. Přípravek vždy užívejte přesně podle příbalové informace nebo pokynů svého lékaře. Úplnou příbalovou informaci najdete v [databázi léků SÚKL](https://prehledy.sukl.cz/prehled_leciv.html#/leciva/0232285).

## Co umí

- **Dopočítá plán** – zadáte datum a čas první tablety a aplikace rozepíše všech 25 dní: kdy si vzít kterou tabletu, do kdy přestat kouřit a kdy kúra končí. Další dny můžete začínat v jiný čas než ten první.
- **Hlídá denní maximum** – ať nastavíte nebo změníte cokoli, během žádných 24 hodin v plánu nevyjde víc tablet, než je maximální denní dávka z letáku.
- **Připomíná tablety** – notifikací v telefonu a navíc exportem do kalendáře (viz níže).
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

## Připomínky – jak doopravdy fungují

Aplikace nemá žádný server, a proto vás může upozornit, **jen dokud je otevřená nebo běží na pozadí**. Když ji telefon uspí nebo ji zavřete, notifikace nepřijde, dokud ji znovu neotevřete.

Proto má aplikace i druhou cestu: v Nastavení si stáhnete soubor **kalendáře (.ics)** se všemi zbývajícími tabletami a nahrajete ho do kalendáře v telefonu. Kalendář připomíná spolehlivě i při zavřené aplikaci. Po změně plánu je potřeba stáhnout soubor znovu.

Na iPhonu a iPadu fungují notifikace až po přidání aplikace na plochu.

## Soukromí

Plán a záznamy o užitých tabletách se ukládají **pouze ve vašem prohlížeči** (`localStorage`). Nikam se neodesílají, aplikace nemá účty, server ani žádné měření návštěvnosti. Na jiném zařízení nebo v jiném prohlížeči proto svůj plán neuvidíte – a když data prohlížeče smažete, smaže se i plán.

## Vývoj

Potřebujete Node.js 22.13+ a [pnpm](https://pnpm.io/) 10.

```bash
pnpm install
pnpm dev        # vývojový server (bez service workeru)
pnpm check      # typy + lint + formátování + testy
pnpm build      # produkční sestavení do dist/
pnpm preview    # naservíruje dist/ – tady jde vyzkoušet offline režim, instalace a notifikace
```

Technologie: Vite, React, TypeScript, vite-plugin-pwa (Workbox), Vitest. Žádný backend.

Struktura:

- `src/domain/` – dávkovací tabulka, výpočet plánu, stavy tablet; čistá logika pokrytá testy
- `src/state/` – ukládaný stav a jeho změny
- `src/platform/` – notifikace, service worker, instalace
- `src/ui/` – obrazovky a texty

## Nasazení

Každý push do větve `main` spustí workflow [`deploy.yml`](.github/workflows/deploy.yml): lint, kontrola formátování, testy, sestavení a publikace na GitHub Pages.

Jednorázové nastavení repozitáře: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Vývoj s AI agenty

Repozitář je připravený pro práci s kódovacími agenty (Claude Code a další):

- [`AGENTS.md`](AGENTS.md) – vstupní bod: co je to za projekt, závazná pravidla, kde co najít (`CLAUDE.md` na něj jen odkazuje)
- [`agent_docs/`](agent_docs/) – zadání, pravidla dávkování, architektura, konvence, pracovní postup a deník vývoje
- `.claude/` – hook, který agentovi připomene zapsat do deníku vývoje, co udělal a proč
