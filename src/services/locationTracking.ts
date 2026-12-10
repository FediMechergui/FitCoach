import { readMotion, startMotionRecognition, stopMotionRecognition, setGpsVehicleFilter } from '../../modules/step-counter';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { appendLiveRoutePoints, liveTrackingGate } from '@/repositories/activityRepo';
import type { GpsFix } from '@/lib/gpsFilter';
import { stepCreditAllowed } from '@/lib/trackingGate';
import { runOutdoorTick } from './outdoorAlerts';
import { outdoorSettings } from '@/repositories/outdoorRepo';
import { ACCURACY_INTERVALS } from '@/lib/outdoorSettings';

/**
 * GPS route tracking for runs / outdoor sessions.
 *
 * Uses expo-location's Android **foreground service**: while a run is tracking,
 * the OS keeps a persistent, non-dismissible notification in the bar and keeps
 * delivering location fixes to the TaskManager task below — even when the app is
 * backgrounded or the screen is off. The task appends each fix to the live route
 * in SQLite (the only channel shared with the headless task context), so the UI
 * can draw the path as a circuit and the distance keeps climbing in the notif.
 *
 * Everything here is best-effort: on a device without GPS, in Expo Go, or if the
 * user denies location, the calls no-op and the walk/run still tracks by steps.
 */

export const ROUTE_TASK = 'fitcoach-route';

interface RouteTaskData {
  locations?: Location.LocationObject[];
}

TaskManager.defineTask(ROUTE_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as RouteTaskData)?.locations;
  if (!locations?.length) return;
  /*
   * Pass accuracy and Doppler speed through untouched rather than filtering
   * here. Both are the receiver's own honest assessment of the fix, and
   * `filterFixes` needs them to tell real movement from the phantom distance a
   * phone invents indoors or while you turn on the spot — a judgement that also
   * needs the recent route, which only the repository can see.
   */
  const fixes: GpsFix[] = locations
    .filter((l) => l?.coords && isFinite(l.coords.latitude) && isFinite(l.coords.longitude))
    .map((l) => ({
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      accuracy: l.coords.accuracy,
      speed: l.coords.speed,
      at: l.timestamp,
    }));
  if (fixes.length) {
    try {
      appendLiveRoutePoints(fixes, await readMotion());
      const gate = liveTrackingGate();
      setGpsVehicleFilter(!stepCreditAllowed(gate));
    } catch {
      // never let a bad DB write crash the background task
    }
    // Splits and interval reps are announced from here, so they reach you with
    // the screen off. Same persisted state as the screen: each fires once.
    try {
      runOutdoorTick();
    } catch {
      // alerts are a convenience
    }
  }
});

export interface LocationPermissions {
  foreground: boolean;
  background: boolean;
}

export async function requestLocationPermissions(): Promise<LocationPermissions> {
  let foreground: boolean;
  let background = false;
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    foreground = fg.granted || fg.status === 'granted';
  } catch {
    foreground = false;
  }
  // Background is a second, separate Android prompt ("Allow all the time").
  if (foreground) {
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      background = bg.granted || bg.status === 'granted';
    } catch {
      background = false;
    }
  }
  return { foreground, background };
}

export async function isRouteTrackingActive(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(ROUTE_TASK);
  } catch {
    return false;
  }
}

// Permission prompts can outlive their session. Invalidate stale starts immediately
// and serialize native start/stop calls so the last request owns the service.
let routeRevision = 0;
let routeOperation: Promise<unknown> = Promise.resolve();
function queueRouteOperation<T>(operation: () => Promise<T>): Promise<T> {
  const next = routeOperation.then(operation, operation);
  routeOperation = next;
  return next;
}

/**
 * Begin GPS route tracking with a persistent foreground-service notification.
 * Returns true if updates actually started.
 */
export async function startRouteTracking(mode: 'walk' | 'run', label?: string): Promise<boolean> {
  const revision = ++routeRevision;
  const perms = await requestLocationPermissions();
  if (!perms.foreground || revision !== routeRevision) return false;
  return queueRouteOperation(async () => {
    if (revision !== routeRevision) return false;
    if (await isRouteTrackingActive()) return revision === routeRevision;

    // The receiver works as hard as the settings ask (Profile → Outdoor & GPS).
    const acc = outdoorSettings().accuracy;
    const every = ACCURACY_INTERVALS[acc];
    await Location.startLocationUpdatesAsync(ROUTE_TASK, {
      accuracy: acc === 'precise' ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
      timeInterval: every.timeMs,
      distanceInterval: every.distanceM, // metres between fixes
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.Fitness,
      foregroundService: {
        notificationTitle: `FitCoach — ${label ?? (mode === 'run' ? 'run' : 'walk')} in progress`,
        notificationBody: 'Tracking your route with GPS. Return to FitCoach to finish.',
        notificationColor: '#4F8CFF',
        killServiceOnDestroy: false,
      },
    });
    if (revision !== routeRevision) return false;
    await startMotionRecognition();
    return revision === routeRevision;
  }).catch(error => {
    // GPS unavailable / permission race / Expo Go — fall back to step tracking.
    console.warn('[route] GPS startup failed:', error instanceof Error ? error.message : String(error));
    return false;
  });
}

export async function stopRouteTracking(): Promise<void> {
  ++routeRevision;
  return queueRouteOperation(async () => {
    setGpsVehicleFilter(false);
    await stopMotionRecognition();
    try {
      if (await isRouteTrackingActive()) await Location.stopLocationUpdatesAsync(ROUTE_TASK);
    } catch {
      // The OS may have already stopped this task.
    }
  });
}
