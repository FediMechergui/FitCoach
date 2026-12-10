# FitCoach

> Private coaching, nutrition & health app — local-first, offline, Android-first.
> Built from [FitCoach-App-Specification.md](FitCoach-App-Specification.md) (v2.0).

---

## Download the app

[Download the FitCoach 4.1.0 Android APK](https://github.com/FediMechergui/FitCoach/releases/download/v4.1.0/FitCoach-4.1.0-vc6.apk). Compatible updates arrive through the app. [App scope](docs/APP-SCOPE.md)

Version 4.1.0 uses runtime **4.1.0**, Android versionCode **6**, package
`com.fitcoach.app` and the existing signing key. Install over the previous app to
keep local records. The phone APK targets **ARM64** and enables release code and
resource shrinking. An x86_64 build profile is also available for emulators.

Compatible JavaScript and asset updates continue on the **preview** OTA channel.
Native changes require another APK; `scripts/native-profile.js` guards that boundary.

### Local Android builds

`npm run build:apk` builds and signs the ARM64 APK on this PC. It requires JDK 17,
Android SDK 35, and the existing ignored `credentials.json` and keystore. It checks
the original signing certificate before and after compilation. Artifacts and SHA256
files go to `builds/`; Gradle caches and temporary files also stay on the build drive.
The existing global cache is not moved or deleted. Gradle is pinned to 8.10.2 for
this Expo SDK / React Native version. Kotlin runs inside Gradle, and a CMake job
pool limits the app's C++ compilation/linking to one job. Metro uses two workers.
Every build regenerates and verifies the embedded update manifest so an APK upgrade
cannot accidentally select cached JavaScript from an earlier local build.
Close memory-heavy applications before building if Windows has little commit
memory available; free GPU memory alone does not resolve compiler memory limits.

- `npm run build:apk -- --check` checks prerequisites and the release key.
- `npm run build:apk -- --emulator` builds a signed x86_64 test APK.
- `npm run build:aab` builds a signed Android App Bundle locally.
- `npm run build:apk:cloud` remains an optional EAS cloud build.
- `npm run release` continues to ship compatible JS/assets through OTA.

### What changed in 4.1.0

- Persisted set, rest, transition and pause clocks; seconds/minutes input and
  editable durations with manual versus clock provenance. Failure sets retain reps.
- Library favorites, recent exercises and aliases; My gym equipment and setup notes;
  machine-specific history and PRs, planned sets, circuits and substitutions.
  Exercise names have their own row; optional setup controls expand on demand.
- Bundled offline Latin-text OCR for equipment and nutrition labels, optional confirmed
  AI equipment suggestions, programme photo/PDF imports and editable voice logs.
  AI uses the user's OpenRouter key and sends records only after explicit selection.
- Native libraries are compressed to reduce the APK download. Android extracts them
  during installation, so installed storage is larger than the APK file size.
- Plate calculator, warm-up load guide, interval and tempo tools, calendar and
  weekly review, pinned/reordered Home sections and a snapshot Android widget.
- Evidence pages explain formulas, populations and limitations. Estimates are not
  presented as measured muscle gain, recovery, calories or personal oxygen loss.
- CSV/GPX exports, reversible activity corrections and manually named saved routes.
- Optional Health Connect summaries and explicit workout exports on Android 14+.
- Always-on walk detection in Walk and Outdoor settings. This opt-in foreground
  service counts observed hardware steps without starting GPS, excludes recognized
  vehicle motion, retains 35 days of unsynced step history and attempts restart after
  reboot. It has a notification off action; manual walks remain separately controlled.
  Android force-stop, revoked permissions and OEM battery restrictions can leave gaps.
- Wi-Fi-only backup selection, overdue status and confirmed backup-account deletion.

Real-world OCR accuracy, vehicle classification and OEM background behavior still
need representative phone testing. Camera-based rep counting and form assessment are
not included: pose landmarks alone do not validate a coaching or measurement claim.

### What changed in 4.0.0

- Database migrations and linked edits are transactional. Daily corrections keep
  record IDs; workouts recalculate calories, volume and chronological PRs after edits.
- One workout can be active at a time. Older unfinished workouts remain recoverable
  drafts and are excluded from completed-workout statistics.
- Manual nutrition targets survive profile edits. Automatic target previews do not
  save until confirmed. Alcohol and supplements stay linked to their diary calories.
- Food forms scroll above the keyboard; barcode portions are confirmed; backdated
  records use their selected local day. Food sources and AI estimates are retained.
- Diet suggestions respect exclusions, refine portions and disclose remaining target
  mismatches. Missing health logs no longer imply recovery or alcohol-free days.
- Onboarding uses the selected units from the start. Daily screens have less repeated
  chrome, stronger contrast and labelled controls. Health history can be corrected;
  report sections are previewed and selected before export.
- Walk/run vehicle detection combines Android activity recognition and timestamped
  raw GPS evidence. Suspected vehicle distance is excluded before route accumulation;
  route gaps are drawn as gaps. Motion recognition is probabilistic, particularly in
  slow traffic or with unusual phone placement.
- GPS is optional, map rendering is on demand, and street-map tiles remain opt-in.
  Balanced GPS samples every five seconds; battery saver every ten. Hardware counts
  cover observed periods only. Force-stop or OS restrictions can interrupt tracking;
  missing time is never filled with invented steps. Daily sensor totals and recorded
  sessions are combined conservatively instead of being added twice.

### Encrypted account backups

The backup-only deployment is [fitcoach-private-backups.netlify.app](https://fitcoach-private-backups.netlify.app).
Code lives in `backup-backend/`; health calculations remain on the phone.

In **You → Backup & account**, create and verify an email account, sign in, then save
your recovery key and enable daily backup. A 24-hour interval makes a backup due;
Android schedules the actual background run. Opening the app catches up missed runs.
The screen shows last success, overdue status, errors and manual retry. Enable
Wi-Fi-only to defer uploads on mobile data. Signing out pauses backups. Account
deletion removes the cloud account and its backups while keeping local records.

Snapshots include profile, logs, routes, routines and saved photos. They are compressed
and encrypted using XChaCha20-Poly1305 on the device, with a native random nonce.
Account tokens, API keys and the recovery key are stored in SecureStore and excluded
from snapshots. The server verifies Netlify Identity credentials and scopes storage to
the verified account. Chunk hashes and a final manifest prevent partial uploads from
replacing completed backups. The latest three completed versions are retained.

Save the recovery key outside the phone: a password reset cannot decrypt old backups.
Restore downloads and validates the snapshot, shows a preview, saves an encrypted local
safety copy, then replaces records in one transaction. Finish active sessions first.
The current limits are 20 MB of photo files and 24 MB per encrypted snapshot; exceeding
a limit reports an error and preserves existing cloud backups.

Netlify setup: deploy with `netlify deploy --prod --build`, enable Identity email/password
registration with email confirmation in the project's dashboard, and retain the provided
account confirmation/password-reset page. No client health-processing API is deployed.

### Verification and releases

Run `npm run typecheck`, `npm run lint`, `npm run verify:engines`,
`npm run verify:repositories` and `npm run verify:upgrade`. Backend isolation/upload tests run with
`npm test --prefix backup-backend`. CI runs repository checks in three time zones.
The repository suite uses real SQLite and injected write failures; engine tests cover
the pure calculations and established feature contracts. Emulator tests complement
these checks; real vehicle recognition and OEM background limits also need a phone.

`npm run release` checks committed/pushed code, tests and the recorded native profile
before publishing an OTA update and GitHub release. After a successful signed native
build, record its baseline with `node scripts/native-profile.js --write --apk=<name>`.
Never record a baseline for a failed or untested build.

---

FitCoach is a personal fitness companion that combines three pillars in one app:

1. **Session tracking** — a universal check-in / check-out flow across strength,
   calisthenics, cardio, outdoor endurance, sports, mind-body and meditation.
2. **Movement tracking** — pedometer / accelerometer walk & run tracking plus a
   passive daily step counter.
3. **Nutrition & coaching** — precise + "honest-log" food logging, water &
   caffeine trackers, a Mifflin-St Jeor calorie/macro calculator, and a
   rule-based Coach-Tips engine.

It also includes a full **health & wellness suite**: an opt-in smoking tracker,
sleep tracking, accurate alcohol logging (grams, calories, standard drinks &
estimated BAC), detailed body-composition (fat/muscle/water mass + FFMI),
menstrual-cycle tracking with hormone-aware training guidance, a chronic-condition
catalogue, a shareable **FIFA-style athlete card** (PNG export), and **PDF reports**
tailored for a nutritionist or a coach.

A **daily check-in streak meter** on the Home dashboard rewards you for opening the
app every day — with a flame count, a 7-day dot row, your best streak, and progress
toward the next milestone.

It ships with a **2,222-exercise library** split by muscle group, **individual muscle**
(lats, traps, front/side/rear delts, upper/lower abs, obliques…) and equipment — each
with a beginner illustration, step-by-step form cues and a **mandatory warm-up** — plus
one-tap **training splits** (Push/Pull/Legs, Upper/Lower, Bro, Full-Body, Arnold),
**saved & updatable custom routines**, a **Tunisian & Mediterranean food database**
(salads, Bsisa, Kafteji…), **habit** & **work-hours** trackers, an honest
**muscle-growth readiness** engine, a 12-week **Trends** dashboard, and offline
**prayer times** + **fasting mode** (Ramadan & intermittent).

Core logging works offline in an on-device SQLite database without an account.
Cloud backups, online food lookup, optional AI tools and street-map tiles need internet.

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | React Native + Expo (managed workflow), TypeScript |
| Navigation | `@react-navigation` (bottom tabs + native stack) |
| State | Zustand |
| Database | `expo-sqlite` + `drizzle-orm` (typed schema) |
| Sensors | `expo-sensors` (`Pedometer` + `Accelerometer` fallback) |
| Background | `expo-task-manager` + `expo-background-fetch` (daily steps) |
| Icons | `@expo/vector-icons`, centralized in `src/constants/icon-map.ts` |
| Charts | Custom, built on `react-native-svg` |
| PDF reports | `expo-print` (HTML→PDF) + `expo-sharing` |
| Card export | `react-native-view-shot` (PNG) + `expo-media-library` |
| Photos | `expo-image-picker` (monthly athlete-card photo) |
| Build | EAS Build → signed **APK** (preview) / **AAB** (production) |

## Project structure

```
App.tsx                     App root: DB bootstrap, providers, navigation
index.ts                    Expo entry
app.config.ts               Expo config (permissions, plugins)
eas.json                    EAS build profiles (preview=APK, production=AAB)
drizzle.config.ts           Drizzle Kit config
scripts/make-assets.js      Generates placeholder icon/splash PNGs
src/
  constants/                icon-map.ts (§8), sessionTypes.ts
  data/                     Seed data: exercises, foods, beverages
  db/                       schema.ts, client.ts, bootstrap.ts, seed.ts
  lib/                      Pure domain engines (see below)
  repositories/             Data access + analytics per domain
  stores/                   Zustand stores (user, session, nutrition, walk, smoking,
                            sleep, alcohol, cycle, conditions, usage)
  services/                 backgroundSteps.ts, pdfReport.ts, cardExport.ts
  hooks/                    usePedometer.ts (live step counting)
  theme/                    Design tokens + ThemeProvider
  components/               ui/ primitives, charts/, ExerciseHero, StreakMeter
  navigation/               RootNavigator, TabNavigator, types
  screens/                  onboarding / home / train / nutrition / stats / profile /
                            smoking / health (sleep, alcohol, cycle, conditions)
```

## Domain engines (`src/lib`)

Pure, unit-testable TypeScript — the "insight" half of the app:

- **`calories.ts`** — Mifflin-St Jeor BMR → TDEE (activity multiplier) → goal
  offset → macro split, plus dynamic TDEE refinement from real weight-trend data.
- **`oneRepMax.ts`** — Epley & Brzycki estimated 1-Rep-Max.
- **`met.ts`** — MET-based calorie-burn estimation (incl. pace-aware walk/run).
- **`pedometer.ts`** — accelerometer peak-detection step counter (low-pass filter
  + adaptive threshold + refractory period) as a fallback to the hardware counter.
- **`bodyType.ts`** — ecto/meso/endo estimate from BMI + waist-hip ratio.
- **`recommendations.ts`** — rule-based Coach-Tips engine with transparent reasoning.
- **`smoking.ts`** — smoking health-impact model (life cost, nicotine, money,
  estimated aerobic/VO₂max penalty, resting-HR elevation, quit-benefit timeline).
- **`alcohol.ts`** — accurate alcohol model: pure-alcohol grams (`ml × ABV × 0.789`),
  7 kcal/g energy, standard drinks (WHO 10 g / US 14 g), and Widmark peak-BAC.
- **`sleep.ts`** — sleep-need/debt and a sleep→performance readiness factor.
- **`bodyComposition.ts`** — fat/lean/muscle/water mass reconciliation + FFMI.
- **`cycle.ts`** — menstrual-cycle phases, predictions, and hormone-aware guidance.
- **`rating.ts`** — FIFA/TCG athlete-rating engine (6 attributes + overall & tier).
- **`conditions.ts`** — chronic-condition catalogue with training/nutrition notes.
- **`habits.ts`** — habit impact model (time cost, projections, honest evidence notes).
- **`time.ts`** — time-range math for logging sleep/work as bedtime→wake (handles
  overnight spans and `HH:MM` parsing).

Every formula above is exercised by `npm run verify:engines` (**2,365 checks**), which
asserts them against known values (BMR, TDEE, 1RM, MET, BAC, FFMI, cycle dates,
time ranges…) and validates library/split integrity.

## Smoking tracker & impact analytics

Opt-in from **Profile → Set up smoking tracker** (or the Nutrition diary card).
Once enabled it:

- Logs cigarettes with one tap (+/− on Home, Nutrition, and the Smoking screen).
- Shows a **smoke-free streak** with the matching US-Surgeon-General recovery
  milestone ("carbon monoxide has cleared", "lung function improving", …).
- Estimates **weekly & projected cost, nicotine, and life-expectancy cost**
  (~11 min/cigarette, Shaw et al. BMJ 2000).
- Estimates **fitness impact**: aerobic-capacity penalty and resting-HR elevation.
- **Correlates with your own logs**: average steps and session calories on days
  you smoked vs. smoke-free days (observational, clearly labelled).
- Feeds **Coach Tips** (e.g. "you trained and smoked today — recovery takes a hit")
  and adds a **Smoking Impact** section to the Stats tab.

All figures are transparent estimates surfaced without judgment.

## Health & wellness suite

Opt-in modules, reachable from **Profile → Health & Wellness** and surfaced on Home,
Stats and Coach Tips:

- **Sleep** — log hours + quality; see 7-night average, sleep debt and a
  performance-readiness factor, plus a correlation of your session output after
  good vs. poor nights.
- **Alcohol** — log beer / wine / spirits / cocktails with adjustable ABV. Computes
  pure-alcohol **grams**, **calories**, **standard drinks**, an **estimated peak BAC**
  (Widmark), weekly total vs. the low-risk guideline, and dry-day count. (33 cl beer
  @ 5%, 75 cl wine @ 9–25%, spirits ≈ 45% are the reference strengths.)
- **Body composition** — a rich weigh-in: weight plus optional body-fat %, muscle
  mass, body-water % and bone mass → derived **fat / lean mass**, muscle-of-lean %,
  water status and **normalized FFMI** with category.
- **Gender & menstrual cycle** — choose your gender identity (with a separate
  biological-sex field kept only for the BMR formula). The opt-in **cycle tracker**
  shows your current phase on a month **calendar** (period / fertile / ovulation),
  predicts your next period, and gives **hormone-aware** training & nutrition guidance
  per phase (follicular = push strength, luteal = favor recovery, …).
- **Chronic conditions** — a catalogue (diabetes, hypertension, asthma, PCOS,
  hypothyroidism, IBS, …) with general, non-diagnostic considerations that flow into
  Coach Tips and the exported reports.

## Athlete card & reports

- **Athlete card** (*Profile → Card & Reports → Athlete card*) — a FIFA/TCG-style card
  with an **Overall** rating and six attributes (STR / END / CON / NUT / REC / DIS)
  computed from your real logged data, a tier (Bronze→Legend), and a **monthly photo**.
  Export it to **PNG** (share or save to Photos) via `react-native-view-shot`.
- **PDF reports** (*Profile → Export PDF reports*) — one-tap **nutritionist** or
  **coach** report rendered on-device (`expo-print`) and opened in the share sheet.
  The nutritionist template leads with nutrition/body-comp/conditions; the coach
  template leads with training/recovery/rating.

## v2 update highlights

- **Per-muscle library (2,222 exercises)** — every muscle individually: traps (shrugs, high
  pulls), lower back (back extensions, good mornings, bird-dog), glutes (hip thrust,
  kickbacks, abduction machine), each delt head, upper/lower abs and obliques — split by
  barbell / dumbbell / machine-cable / bodyweight, with a `sub_muscle` filter.
- **Mandatory warm-ups** — every muscle group has a required warm-up (from the v2
  reference); active sessions show a warm-up **checklist** before working sets and each
  exercise page shows its muscle's warm-up.
- **Custom routines** — save any session as a named routine from the recap; saving with
  the same name **updates** it. Start routines one-tap from the Train tab.
- **Editable custom exercises** — full category choices (session type, muscle group,
  individual muscle, equipment) matching the library structure; edit any custom exercise
  from the library (pencil icon).
- **Muscle-growth readiness** (Stats → Muscle Growth) — per-muscle scoring against the
  evidence: 10–20 hard sets/week, progressive overload trend, 48–72 h recovery spacing,
  protein ≥1.6 g/kg and 7 h+ sleep gates, plus a realistic natural gain-rate range by
  training age. No fabricated numbers.
- **Trends** (Stats → Trends) — 12 weeks of weekly-bucketed charts: weight, calories,
  protein, water, caffeine, lifting volume, active minutes, steps, sleep, mood, work
  hours, alcohol, cigarettes, habit minutes — plus a fat-distribution card (body type,
  WHR, waist trend).
- **Prayer times** — fully offline solar calculation (Fajr/Sunrise/Dhuhr/Asr/Maghrib/
  Isha) with Tunisia/MWL/ISNA/Egypt/Umm-al-Qura methods, GPS or Tunisian city presets,
  and a next-prayer countdown.
- **Fasting mode** — Ramadan (Suhoor = Fajr, Iftar = Maghrib, auto-synced with prayer
  times) or intermittent eating windows; live fasting timer, fasted-day streak, fasting
  banner in the nutrition diary, and fasted-training guidance.
- **Foods v2** — 9 Tunisian salads (Mechouia, Slata Tounsiya, Houria…), Kafteji, Mlewi
  and **Bsisa**; the honest-log estimator recognizes them by name.
- **Fixed**: the Edit Profile / change-goal screen (now null-safe, validated, and shows
  the recalculated targets immediately after saving).

## Exercise library, splits & beginner guides

- **2,222 exercises** ([src/data/exercises.ts](src/data/exercises.ts)) organized by muscle
  group and split by equipment family. The library screen filters by **session type ·
  muscle · equipment** and searches by name.
- **Beginner how-to**: each exercise detail shows an SVG **movement illustration**
  (drawn per movement pattern — squat, hinge, press, row, curl…), what it works, the
  gear needed, and **step-by-step form cues** ([ExerciseIllustration](src/components/ExerciseIllustration.tsx)).
- **Training splits** ([src/data/splits.ts](src/data/splits.ts)): Push/Pull/Legs,
  Upper/Lower, Bro, Full-Body and Arnold. Pick a split → pick a day → the session is
  **pre-loaded** with that day's exercises, which you can freely edit.

## Tunisian & Mediterranean food database

The food search ([src/data/foods-tunisian.ts](src/data/foods-tunisian.ts)) adds the full
Tunisian reference — dishes (couscous, brik, lablabi, ojja, mloukhia…), pasta, breads &
sweets, cheeses, milks, legumes, grains, nuts, fruits, meats, seafood and vegetables —
each with estimated macros and a category filter. The **honest-log** estimator also
recognizes Tunisian dishes by name (e.g. "couscous with lamb").

## Habits & work-hours trackers

- **Habits** ([src/lib/habits.ts](src/lib/habits.ts), [HabitsScreen](src/screens/health/HabitsScreen.tsx)):
  a generalized tracker for habits like **doom-scrolling** (time-based) or others you
  choose to log. It reports the honest impact — **time cost** and projected hours/year, a
  **free-day streak**, a **late-night share** (sleep displacement), and a **correlation
  with your own sleep and training**. Crucially, it states **what the evidence actually
  supports** and refuses to invent scary claims where research doesn't back them; framing
  is non-shaming and a slip just restarts a counter.
- **Work hours** ([WorkScreen](src/screens/health/WorkScreen.tsx)): log your day as a
  **start → end** time range (minus breaks) with a focus-quality rating; see weekly totals
  and a gentle nudge when long weeks start crowding out sleep and training.

## Time-range logging

Sleep and work can be logged as a **from → to** time range (`HH:MM`), which derives the
duration in **hours + minutes** (handling overnight spans like 23:30 → 07:00) while
keeping the quick-entry buttons and quality ratings.

## Walk & run tracking

Use the phone's step hardware for a lighter session, or enable GPS for measured
distance and an optional route map ([walkTracking.ts](src/services/walkTracking.ts)):

- On **Start**, FitCoach requests the **Physical-activity** (pedometer) and
  **Notification** permissions in-app — no digging through system settings.
- **Hardware step counter** (TYPE_STEP_COUNTER) is the primary source. A foreground
  service keeps observations running during a session; Android can still stop it.
  The **accelerometer fallback** runs at 25 Hz while the app can execute.
- Motion recognition and raw GPS evidence filter likely vehicle travel. Recovery
  excludes unobserved gaps; GPS jumps never become straight-line route shortcuts.
- **No more lag**: steps live in an in-memory counter the UI polls directly; SQLite
  is only a crash-safe backup flushed every 3 s (the old per-step DB writes are gone).
- A **sticky notification** accompanies active sessions and is dismissed when you
  finish or discard. Sessions reattach after a restart using saved observations;
  force-stopped or unobserved time is never presented as measured steps.

> Requires a native build (EAS or a dev client); runtime permissions don't work in
> Expo Go.

## Daily check-in streak

The Home dashboard shows a **streak meter** ([`StreakMeter`](src/components/StreakMeter.tsx))
driven by [`usageRepo`](src/repositories/usageRepo.ts): the app records one `app_open_logs`
row per day on launch, and the meter shows your **current streak** (consecutive days
opened), a **7-day dot row**, your **best** streak and total days, and a progress bar to
the next milestone (3 / 7 / 14 / 30 / 60 / 100 / 200 / 365 days). This is separate from the
*training* streak (consecutive training days) shown in the header and Stats.

## Exercise imagery

Each exercise gets a coherent, self-contained hero image (`ExerciseHero`) — a
session-type–tinted gradient with the exercise's glyph — shown as a thumbnail in the
library and a banner on the exercise detail, so activities are visually recognizable
without shipping copyrighted photos. Real photos/GIFs can replace it later without
changing call sites.

---

## Getting started

```bash
npm install
npm run start           # Expo dev server — press "a" for Android
```

Run on a device with **Expo Go** (sensors/pedometer need a physical device) or
build a dev client:

```bash
npx expo install expo-dev-client
eas build -p android --profile development
```

### Regenerate app icons

The app icon, adaptive icon, splash and favicon in `assets/` are generated by a
small dependency-free raster script (a dumbbell mark on a blue→teal gradient).
Tweak the colors/mark in the script and regenerate:

```bash
node scripts/make-assets.js
```

## Building an installable APK (EAS)

```bash
# One-time
npm install -g eas-cli
eas login
eas build:configure

# Installable APK for your own phone (preview profile → buildType: apk)
npm run build:apk          # eas build -p android --profile preview

# Play Store bundle (production profile → app-bundle)
npm run build:aab          # eas build -p android --profile production
```

EAS handles signing automatically. The `preview` APK can be sideloaded directly.

## Micronutrients & supplements

Beyond macros, FitCoach tracks **vitamins and minerals** and ties them to foods and pills
— without ever touching the calorie/macro math (verified in the engine tests).

- **13 vitamins + 11 minerals + omega-3** with sex-specific RDIs ([micros.ts](src/lib/micros.ts)).
- **194 foods** carry curated per-serving micronutrient data ([foodMicros.ts](src/data/foodMicros.ts));
  logging one stores its scaled micros denormalized on the entry, so history is stable.
  Composite/fast foods contribute macros only — the UI is explicit that micro totals reflect
  "foods & pills with known data", a floor rather than a guess.
- **Micronutrients screen** (Nutrition diary → card): each nutrient as **% of RDI** with
  low/ok/over status, a "running low" gap list, and a food-vs-supplement source split, with
  date paging synced to the diary.
- **Supplements** ([supplements.ts](src/data/supplements.ts), [SupplementsScreen](src/screens/nutrition/SupplementsScreen.tsx)):
  - **Micronutrient pills** (multivitamin, D3, magnesium, zinc, iron, C, B12, omega-3, calcium,
    folate) whose doses **count toward the same micro totals** as food.
  - **Performance & wellness** (creatine, caffeine, beta-alanine, citrulline, whey,
    **ashwagandha**, L-theanine, melatonin, collagen, ZMA, probiotics) tracked for dose &
    consistency with **honest evidence ratings** (strong / moderate / limited / mixed) — no hype.
  - Build a **stack** for one-tap daily logging, with per-supplement streaks.

## Over-the-air updates (no reinstalls)

The app updates itself via **EAS Update** (`expo-updates`): JS and content changes
ship straight into installed builds — no new APK.

```bash
# publish an update with patch notes + a git tag (recommended)
npm run release                       # message = latest CHANGELOG title
npm run release "hotfix: …"           # custom patch-note message

# alias using the same compatibility and validation gates
npm run update:push                   # = node scripts/release.js
```

`npm run release` reads the current version from [`src/data/changelog.ts`](src/data/changelog.ts),
publishes the JS bundle to the `preview` channel with the patch-note text, creates & pushes a
**git tag**, and publishes a matching **GitHub Release** so the repo's **Releases** tab shows a
titled, "Latest"-badged entry (not just a bare tag). Add a new entry to the top of `changelog.ts`
(and mirror it in [`CHANGELOG.md`](CHANGELOG.md)) before releasing — the app shows it under
**Profile → What's new**, and the GitHub Release body is pulled from the matching `CHANGELOG.md` section.

> The GitHub Release step needs either the **`gh` CLI** (authenticated via `gh auth login`) or a
> **`GITHUB_TOKEN`** env var with `repo` scope. If neither is present, the OTA update and git tag
> still ship and the script prints a "Draft a new release" link to publish the tag manually.

- Installed apps **download the update on launch** and apply it on the next start; **Profile →
  App version** shows the release and an **"Up to date ✓"** status.
- **Profile → Check for app updates** downloads and applies immediately.
- The changelog "version" is a display label, decoupled from the native `version` /
  `runtimeVersion` (which stays fixed so OTA compatibility never breaks).
- `runtimeVersion: { policy: 'appVersion' }` guards compatibility: an update only
  applies to builds whose native runtime matches, so a JS update can never land on
  an APK missing its native modules.
- **Native changes** (new permissions, new native modules, SDK upgrades) still
  require a rebuild: `npm run build:apk`. Rule of thumb — if `package.json` gained
  a native dependency or `app.config.ts` changed, rebuild; otherwise `update:push`.

## Scripts

| Script | Purpose |
|---|---|
| `npm run start` | Expo dev server |
| `npm run android` | Launch on Android |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run verify:engines` | Run 2,365 domain and regression checks |
| `npm run verify:repositories` | Test real SQLite transactions, tracking and encrypted restore |
| `npm run verify:upgrade` | Test the captured v42 database migration and rollback |
| `npm run db:generate` | Generate Drizzle SQL migrations (optional; runtime uses a bootstrap DDL) |
| `npm run build:apk` | EAS preview APK |
| `npm run build:aab` | EAS production AAB |

## Data & migrations

The schema is defined once in `src/db/schema.ts` (Drizzle) and created at runtime
by an idempotent `CREATE TABLE IF NOT EXISTS` bootstrap in `src/db/bootstrap.ts`
(guarded by `PRAGMA user_version`). Newer columns are added via a guarded
`ALTER TABLE ADD COLUMN` migration step, so an existing dev database upgrades
cleanly.

**Your logs are never broken by library updates.** The exercise library is
**upserted by a stable `slug`** (falling back to name for older databases) rather
than deleted and re-inserted — see [src/db/seed.ts](src/db/seed.ts). Because
`exercise_logs.exercise_id` references those rows, this keeps every past workout
pointing at the right exercise even as the library grows from 46 to 2,222 entries.
Nutrition/alcohol/session logs likewise store their values denormalized at log
time, so editing a food or exercise definition never rewrites history.

`drizzle-kit generate` is available for diffing/reference but is not required at
runtime, which keeps the managed Expo build free of a Metro `.sql` transformer.

## Privacy

Local-first by design: all health, body, nutrition, smoking, alcohol, sleep and
cycle data stays in an on-device SQLite database. No account or connection is
required; PDF/PNG exports are generated on-device and only leave via the share
sheet you invoke. Optional encrypted account backups upload snapshots to Netlify;
this is backup and restore, not live multi-device synchronization. Android system
backup is disabled to avoid unencrypted copies of the health database.

Health features (smoking, alcohol, cycle, conditions, BAC, body composition)
surface **general, educational estimates — not medical advice**. FitCoach always
defers to your clinician.

## Roadmap (from the spec)

- **Phase 1 (this build):** universal sessions, full activity library, stats,
  walk/run tracking, nutrition (precise + honest log, water, caffeine), calorie
  calculator, onboarding, local storage, EAS APK — **plus** the health & wellness
  suite: smoking, sleep, alcohol, body composition, gender & menstrual-cycle
  tracking, chronic conditions, the athlete card (PNG), and PDF reports — plus a
  2,222-exercise library with beginner guides, training splits, a Tunisian food
  database, habit & work-hours trackers, and a daily check-in streak.
- **Delivered since the original spec:** barcode scanning, saved routine prescriptions,
  optional GPS maps and encrypted account backup/restore.
- **Future:** wearable imports, explicit multi-device conflict resolution and more export formats.
- **Phase 3:** ML recommendations, wearables, deeper report exports (CSV).
