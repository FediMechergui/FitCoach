import React, { useEffect, useState } from 'react';
import { View, Alert, Switch } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pedometer } from 'expo-sensors';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatTile } from '@/components/ui/StatTile';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Row, Badge } from '@/components/ui/misc';
import { PageHero } from '@/components/ui/PageHero';
import { RouteSummaryCard } from '@/components/RouteSummaryCard';
import type { RootStackParamList } from '@/navigation/types';
import { useWalkStore, type WalkStopResult } from '@/stores/walkStore';
import { sessionGpsMarker } from '@/repositories/outdoorRepo';
import { getLiveWalk } from '@/repositories/activityRepo';
import { useUserStore } from '@/stores/userStore';
import { useLiveWalk } from '@/hooks/usePedometer';
import { WeatherCard } from '@/components/WeatherCard';
import { latestReading } from '@/repositories/weatherRepo';
import { weatherAdvice, HEAT_BAND_COLOR, HEAT_BAND_LABEL } from '@/lib/weather';
import { formatDuration, formatDistance, formatPace } from '@/lib/format';
import { PostSessionCard } from '@/components/PostSessionCard';
import { activityFor, outdoorCalories, requiresGps } from '@/lib/outdoorActivities';
import { loadCalorieFactor, profileFor } from '@/lib/loadProfile';
import { postSessionMargins, sessionStrain } from '@/lib/postSession';
import { isSmokingEnabled } from '@/repositories/smokingRepo';
import { AlwaysOnWalkCard } from '@/components/AlwaysOnWalkCard';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type WalkRoute = RouteProp<RootStackParamList, 'Walk'>;

const SOURCE_LABEL = { pedometer: 'Pedometer', accelerometer: 'Accelerometer', gps: 'GPS' } as const;

export function WalkScreen() {
  const theme = useTheme();
  const navigation = useNavigation<Nav>();
  const route = useRoute<WalkRoute>();
  // The activity decides the label, what it is recorded as, the MET floor and
  // whether a carried load is asked for; the gait decides how steps become
  // distance. A plain `mode` still works, so every old link keeps its meaning.
  const requestedActivity = activityFor(route.params?.activity ?? route.params?.mode ?? 'walk');
  const initialMode = requestedActivity.gait === 'run' ? 'run' : 'walk';
  const [packKg, setPackKg] = useState('');
  const [useGps, setUseGps] = useState(true);
  const [showMap, setShowMap] = useState(false);

  const walk = useWalkStore();
  const user = useUserStore((s) => s.user);
  const weightKg = useUserStore((s) => s.currentWeightKg) ?? 75;

  const [hardwareAvailable, setHardwareAvailable] = useState<boolean | null>(null);
  const [summary, setSummary] = useState<(WalkStopResult & { endedAt: number }) | null>(null);
  const activity = walk.active ? activityFor(walk.activity) : summary ? activityFor(summary.activity) : requestedActivity;

  useEffect(() => {
    Pedometer.isAvailableAsync().then(setHardwareAvailable).catch(() => setHardwareAvailable(false));
  }, []);

  // Reconnect to a session that kept running while the app was backgrounded.
  useFocusEffect(
    React.useCallback(() => {
      useWalkStore.getState().resume();
    }, [])
  );

  useLiveWalk(walk.active);

  const distanceM = walk.distanceM;
  const packLoadKg = parseFloat(packKg.replace(',', '.'));
  const loadKg = Number.isFinite(packLoadKg) && packLoadKg > 0 ? packLoadKg : 0;
  const loadFactor = loadKg > 0 ? loadCalorieFactor(profileFor({ slug: 'rucking' }), weightKg, loadKg) : 1;
  /*
   * A hike at walking pace is not a walk, and a ride is not a run: the one
   * outdoor calorie sum (lib/outdoorActivities) floors the pace MET at the
   * activity's own, uses the cycling curve for a wheel, and scales by a
   * carried pack. The store saves the SAME sum, so the number you watched is
   * the number that is kept. While a session runs it reads the activity and
   * pack it was started with, not whatever this screen was opened for.
   */
  const calories = outdoorCalories({
    activity,
    weightKg,
    distanceM,
    durationSec: walk.elapsedS,
    activeSec: walk.activeS,
    steps: walk.steps,
    loadKg: walk.active ? walk.loadKg : loadKg,
  });
  // Pace from MOVING time, so pausing at a crossing doesn't make you look slower.
  const pace = distanceM > 0 && walk.activeS > 0 ? walk.activeS / (distanceM / 1000) : null;
  const unit = user?.unitPreference ?? 'metric';

  const start = () => {
    // One GPS trace at a time: a training session measuring distance owns it.
    if (sessionGpsMarker() && getLiveWalk()?.active) {
      Alert.alert('A session is using GPS', 'Finish or stop GPS in your training session first — only one route can be traced at a time.');
      return;
    }
    setSummary(null);
    warnedNoGps.current = false;
    walk.start(initialMode, activity.key, loadKg, useGps || requiresGps(activity));
  };
  const gpsOnly = requiresGps(activity);

  // Permissions resolve a moment after start (the dialogs and GPS handshake run
  // in the background so the UI isn't blocked). Warn once, when we actually know
  // GPS didn't come up — rather than guessing before the answer exists.
  const warnedNoGps = React.useRef(false);
  React.useEffect(() => {
    if (!walk.active || warnedNoGps.current) return;
    const p = walk.permissions;
    if (p && !p.gps && (useGps || gpsOnly)) {
      warnedNoGps.current = true;
      Alert.alert(
        gpsOnly ? 'GPS unavailable for this ride' : 'GPS unavailable — tracking steps only',
        gpsOnly
          ? 'Ride distance needs GPS. Turn on device location, allow FitCoach to use it, then finish and start a new ride.'
          : 'To record a route, turn on device location, allow FitCoach to use it, then finish and start a new activity.'
      );
    }
  }, [walk.active, walk.permissions, useGps, gpsOnly]);
  const stop = () => {
    try {
      const result = walk.stop();
      if (result) setSummary({ ...result, endedAt: Date.now() });
    } catch (error) {
      Alert.alert('Could not save activity', error instanceof Error ? error.message : 'Try finishing the activity again.');
    }
  };

  const perms = walk.permissions;
  // The two things that make background tracking real, shown separately so it's
  // obvious which channel is live.
  const hwActive = walk.source === 'pedometer' || !!perms?.hardware;
  const gpsActive = walk.usingGps || !!perms?.gps;

  if (summary) {
    // A run is a session too: the margins after it, from its own duration and pace.
    const strain = sessionStrain({
      sessionType: activity.sessionType,
      flow: 'cardio',
      durationMin: summary.durationS / 60,
      distanceM: summary.distanceM,
    });
    const margins = postSessionMargins(strain, 'cardio', { smokingEnabled: isSmokingEnabled() });
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: theme.spacing.md }}>
          <Icon icon="core.check" size={48} color={theme.colors.accent} />
          <Text variant="h1">{activity.label} saved</Text>
        </View>
        <RouteSummaryCard
          route={summary.route}
          distanceLabel={formatDistance(summary.distanceM, unit)}
          share={{ kind: 'walk', id: summary.walkId }}
        />
        <Row>
          {activity.gait === 'none' ? (
            <StatTile icon="cardio.pace" label="Avg speed" value={summary.activeS > 0 ? `${((summary.distanceM / 1000) / (summary.activeS / 3600)).toFixed(1)}` : '—'} sub="km/h" />
          ) : (
            <StatTile icon="cardio.steps" label="Steps" value={summary.steps.toLocaleString()} />
          )}
          <StatTile icon="cardio.gps" label="Distance" value={formatDistance(summary.distanceM, unit)} accent={theme.colors.outdoor} />
        </Row>
        <Row>
          <StatTile icon="core.timer" label="Moving time" value={formatDuration(summary.activeS)} sub={summary.durationS - summary.activeS > 30 ? `${formatDuration(summary.durationS)} in all` : undefined} />
          <StatTile icon="cardio.pace" label="Pace" value={formatPace(summary.avgPace, unit)} />
        </Row>
        <Row>
          <StatTile icon="nutrition.calories" label="Calories" value={`${summary.calories}`} sub="kcal" accent={theme.colors.calories} />
        </Row>
        <PostSessionCard endedAt={summary.endedAt} strain={strain} margins={margins} title={`After this ${activity.label.toLowerCase()}`} />
        <Button title="Done" onPress={() => navigation.navigate('Main')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHero
        icon={activity.icon}
        color={theme.colors.outdoor}
        title={activity.label}
        right={
          <Badge
            label={gpsOnly ? 'GPS' : walk.active ? SOURCE_LABEL[walk.source] : hardwareAvailable === false ? 'Accelerometer' : 'Pedometer'}
            color={hardwareAvailable === false ? theme.colors.warning : theme.colors.accent}
          />
        }
      />

      <Card>
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          <ProgressRing
            progress={walk.active ? (walk.steps % 1000) / 1000 : 0}
            size={200}
            strokeWidth={16}
            color={theme.colors.accent}
          >
            <View style={{ alignItems: 'center' }}>
              <Text variant="display" style={{ fontVariant: ['tabular-nums'] }}>
                {activity.gait === 'none' ? (distanceM / 1000).toFixed(2) : walk.steps.toLocaleString()}
              </Text>
              <Text variant="caption" color="textMuted">
                {activity.gait === 'none' ? 'km' : 'steps'}
              </Text>
            </View>
          </ProgressRing>
          <Text variant="h2" style={{ fontVariant: ['tabular-nums'] }}>
            {formatDuration(walk.elapsedS)}
          </Text>
          {walk.active && walk.elapsedS - walk.activeS > 30 && (
            <Text variant="caption" color="textMuted">
              {formatDuration(walk.activeS)} moving · {formatDuration(walk.elapsedS - walk.activeS)} paused
            </Text>
          )}
        </View>
      </Card>

      <Row>
        <StatTile icon="cardio.gps" label="Distance" value={formatDistance(distanceM, unit)} accent={theme.colors.outdoor} />
        <StatTile icon="cardio.pace" label="Pace" value={formatPace(pace, unit)} />
        <StatTile icon="nutrition.calories" label="Calories" value={`${calories}`} accent={theme.colors.calories} />
      </Row>

      {/* Live GPS route (runs) */}
      {walk.active && walk.usingGps && (
        <Card>
          <Row gap={8} style={{ alignItems: 'center', marginBottom: 6 }}>
            <Icon icon="cardio.gps" size={16} color={theme.colors.outdoor} />
            <Text variant="label" color="textMuted">Live route</Text>
          </Row>
          <Button title={showMap ? "Hide map" : "Show route map"} variant="ghost" onPress={() => setShowMap(!showMap)} />
          {showMap && <RouteSummaryCard route={walk.route} distanceLabel={formatDistance(distanceM, unit)} />}
        </Card>
      )}

      {/* Auto-pause banner */}
      {walk.active && walk.paused && (
        <Card accent={theme.colors.warning}>
          <Row gap={10} style={{ alignItems: 'center' }}>
            <Icon icon="core.info" size={18} color={theme.colors.warning} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" style={{ color: theme.colors.warning }}>Auto-paused</Text>
              <Text variant="caption" color="textMuted">
                {walk.pauseReason || 'No movement detected.'} It resumes on its own as soon as you start moving again.
              </Text>
            </View>
          </Row>
        </Card>
      )}

      {/* Tracking status — the two channels that make background tracking work */}
      {walk.active && (
        <Card accent={(gpsOnly || hwActive) && gpsActive ? theme.colors.success : theme.colors.warning}>
          <View style={{ gap: 8 }}>
            {!gpsOnly && <SourceRow
              ok={hwActive}
              label="Hardware step counter"
              detail={
                hwActive
                  ? 'Counting observed sensor steps. Background coverage depends on Android keeping the tracking service active.'
                  : perms
                    ? 'Not active — using the accelerometer, which only counts while the app is open. Enable “Physical activity” for FitCoach in Android settings.'
                    : 'Connecting…'
              }
            />}
            <SourceRow
              ok={gpsActive}
              label="GPS route tracking"
              detail={
                gpsActive
                  ? 'Recording GPS while the foreground service runs. Force-stop and some battery restrictions can interrupt recording.'
                  : perms
                    ? !useGps && !gpsOnly
                      ? 'Off by choice. Distance is estimated from observed steps; motion recognition helps filter vehicle travel.'
                      : 'Not active — enable Location in Android settings to record a route.'
                    : 'Connecting…'
              }
            />
          </View>
        </Card>
      )}

      {perms && !perms.notifications && walk.active && (
        <Text variant="caption" color="textFaint" center>
          Notifications are off — enable them for FitCoach to see the session in your
          notification bar.
        </Text>
      )}

      {!gpsOnly && !walk.active && perms && !perms.motion && (
        <Text variant="caption" color="warning" center>
          Motion permission was denied. Enable “Physical activity” for FitCoach in Android settings to count steps.
        </Text>
      )}

      {!gpsOnly && hardwareAvailable === false && !walk.active && (
        <Text variant="caption" color="textFaint" center>
          No hardware step counter detected — FitCoach will use GPS distance and the accelerometer.
        </Text>
      )}

      {/*
        The one activity that is always outdoors, so the weather matters most
        here. Before you start: is it safe, and what pace to expect. During: a
        one-line reminder, since heat advice matters more at minute 40 than at
        minute 0.
      */}
      {!walk.active ? (
        <>
        <Card style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="bodyStrong">Record GPS route</Text>
            <Switch accessibilityLabel="Record GPS route" value={useGps || gpsOnly} disabled={gpsOnly} onValueChange={setUseGps} />
          </Row>
          <Text variant="caption" color="textMuted">{useGps || gpsOnly ? 'Measures distance and helps detect vehicle travel. Viewing the map is optional.' : 'Lower battery use. Distance is estimated from steps; vehicle detection depends on motion recognition.'}</Text>
          <Text variant="caption" color="textMuted">Vehicle detection is an estimate. Slow traffic and unusual phone placement can be misclassified.</Text>
        </Card>
        <WeatherCard plannedActiveMin={activity.plannedMin} />

        <Card style={{ gap: 8 }}>
          <Text variant="caption" color="textMuted">{activity.blurb}</Text>
          {gpsOnly && (
            <Text variant="caption" color={theme.colors.warning}>
              Location must be on for this one — a bike has no steps to count, so the route is the distance.
            </Text>
          )}
          {activity.carries && (
            <Input
              label="Pack / carried load (kg, optional)"
              value={packKg}
              onChangeText={setPackKg}
              placeholder="0"
              keyboardType="numeric"
            />
          )}
          {activity.carries && loadKg > 0 && (
            <Text variant="caption" color="textFaint">
              {loadKg} kg on your back at {Math.round(weightKg)} kg bodyweight — about{' '}
              {Math.round((loadFactor - 1) * 100)}% more than carrying nothing.
            </Text>
          )}
        </Card>
        </>
      ) : (
        <WalkWeatherLine />
      )}

      {!walk.active ? (
        <Button
          title={walk.starting ? 'Starting…' : activity.verb}
          icon="core.start"
          size="lg"
          onPress={start}
          disabled={walk.starting}
          color={theme.colors.accent}
        />
      ) : (
        <Button title="Finish" icon="core.end" size="lg" onPress={stop} color={theme.colors.danger} />
      )}
      {!walk.active && <AlwaysOnWalkCard />}
    </Screen>
  );
}

/** One tracking channel's live status: green when it's actually running. */
function SourceRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  const theme = useTheme();
  const color = ok ? theme.colors.success : theme.colors.warning;
  return (
    <Row gap={10} style={{ alignItems: 'flex-start' }}>
      <Icon icon={ok ? 'core.check' : 'core.info'} size={17} color={color} />
      <View style={{ flex: 1 }}>
        <Text variant="label" style={{ color }}>{label}</Text>
        <Text variant="caption" color="textMuted">{detail}</Text>
      </View>
    </Row>
  );
}

/**
 * A single line while moving: the band, and the one thing to remember. Reads
 * the stored reading only — no fetch mid-session, the foreground service is
 * busy enough.
 */
function WalkWeatherLine() {
  const theme = useTheme();
  const reading = latestReading();
  if (!reading) return null;
  const advice = weatherAdvice(reading, { plannedActiveMin: 45 });
  if (advice.band === 'ideal' || advice.band === 'cool') return null;
  return (
    <Row gap={8} style={{ alignItems: 'center', paddingHorizontal: 4 }}>
      <Icon icon="weather.thermo" size={14} color={HEAT_BAND_COLOR[advice.band]} />
      <Text variant="caption" color="textMuted" style={{ flex: 1 }} numberOfLines={2}>
        {HEAT_BAND_LABEL[advice.band]}, feels like {Math.round(advice.feelsLike)}° — {advice.points[0]}
      </Text>
    </Row>
  );
}
