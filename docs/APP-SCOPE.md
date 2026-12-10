# FitCoach app scope

FitCoach is an Android-first personal fitness diary. One local profile ties together workouts, meals, measurements and daily habits. The core diary works offline. Five tabs lead to the workflows below. [Screen registry](../src/navigation/RootNavigator.tsx) · [Tabs](../src/navigation/TabNavigator.tsx)

| Area | What a user can do | Records or device features involved |
| --- | --- | --- |
| Onboarding and Home | Set units, measurements and goals. Review the day, start logging and arrange dashboard sections. | Profile, nutrition goals, weight history, daily summaries and layout preferences |
| Workout planning | Browse exercises, alternatives, methods, splits and ready sessions. Save routines, assign gym equipment, schedule sessions and review imported plans. | Exercise catalog, aliases and favorites, equipment, prescriptions, routines and calendar |
| Workout recording | Start, pause, resume and finish a workout. Log sets, load, reps, distance and time. Review history, correct entries and compare personal records. | Active draft, work and rest intervals, set provenance, exercise logs, machine-specific PRs |
| Outdoor activity and places | Track walks, runs and rides, review laps, correct activity totals, name routes and share route images or GPX. Enable passive step counting or GPS independently. | Android motion sensors, background service, GPS fixes, route segments, daily totals and place visits |
| Food and drink | Log meals for a selected date. Search the food catalog, scan a barcode, review a food photo, create a food or composed dish, and reuse meals or diet plans. | Portions, calories, macros, micronutrients, beverages, hydration and caffeine |
| Health and habits | Record sleep, work, smoking, alcohol, supplements, body measurements, cycle, conditions, hormones, habits, prayer and fasting. | Optional modules, daily observations and linked diary entries |
| Stats and reports | Review training progression, trends and growth estimates. Inspect calculation sources, select report sections and export records. | Recorded measurements, derived statistics, evidence pages, PDF and CSV export |
| Identity and progression | Customize an athlete card, earn achievements and ranks, take challenges, follow paths and spend earned points in the Souk. | Local progress, points, purchases, photos and shareable cards |
| Profile and connections | Change preferences, review release notes, check for updates, connect Health Connect, pin a widget or manage encrypted backups. | Android permissions, secure storage, local database, Expo Updates and backup account |

## Data and services

The Expo SDK 52 app uses React Native, React Navigation and Zustand. Screens and stores call repositories backed by SQLite and Drizzle. Database bootstrap and migrations maintain schema version 44. The workout timeline, exercise history and food diary need to survive both application restarts and upgrades. [Repositories](../src/repositories) · [Database bootstrap](../src/db/bootstrap.ts)

Two local Android modules implement the step counter and device tools, including offline OCR, Health Connect and the widget. Public food lookup uses Open Food Facts. Weather uses Open-Meteo. Map tiles are optional. OpenRouter powers user-selected AI features. Netlify Identity and the backup service handle account access and encrypted uploads. The device holds the recovery key. Social features are specified for future work and disabled in the app. [Device modules](../modules) · [Services](../src/services) · [Backup backend](../backup-backend) · [Social feature flag](../src/social/contracts.ts)

## Updates and verification

The published 4.1.1 ARM64 APK uses package `com.fitcoach.app`, native runtime 4.1.0, Android version code 7 and Expo channel `preview`. Compatible JavaScript and asset updates can reach that installation over the air. A native change requires a new compatible APK with a higher version code and the original signing identity. The Netlify service has its own deployment lifecycle. [App configuration](../app.config.ts) · [Native baseline](../scripts/native-baseline.json) · [Netlify configuration](../netlify.toml)

CI checks types, lint, engine behavior, SQLite repositories and upgrades in three time zones. A separate job tests the backup backend. Android bundle export and the release preflight check packaging and runtime compatibility. Phone testing is still needed for real sensor accuracy, permission dialogs, background restarts, TalkBack, Health Connect, OCR and delivery of an update to an installed APK. [CI workflow](../.github/workflows/verify.yml)
