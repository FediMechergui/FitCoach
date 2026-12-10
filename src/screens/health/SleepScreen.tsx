import { LogDatePicker } from '@/components/LogDatePicker';
import { sleepForDate, logSleep, deleteSleep, logNap } from '@/repositories/sleepRepo';
import { todayISO } from '@/lib/date';
import React, { useCallback, useState } from 'react';
import { Alert, View, Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatTile } from '@/components/ui/StatTile';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { BarChart } from '@/components/charts/BarChart';
import { Row, SectionHeader, Divider } from '@/components/ui/misc';
import { PageHero } from '@/components/ui/PageHero';
import { useSleepStore } from '@/stores/sleepStore';
import { sleepTrainingCorrelation } from '@/repositories/sleepRepo';
import { assessNight, SLEEP_QUALITY_LABELS } from '@/lib/sleep';
import { rangeMinutes, minutesToHM, minutesToHours } from '@/lib/time';
import { NAP_BAND_META, napAdvice, napValue } from '@/lib/naps';

const HOUR_OPTIONS = [4, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10];

const NAP_OPTIONS = [10, 15, 20, 30, 45, 60, 90];

export function SleepScreen() {
  const theme = useTheme();
  const [date, setDate] = useState(todayISO);
  const { summary, lastNight, naps, napMinutesToday, load, log, logRange, addNap, removeNap } = useSleepStore();
  const [mode, setMode] = useState<'quick' | 'range'>('quick');
  const [hours, setHours] = useState(lastNight ?? 8);
  const [bedtime, setBedtime] = useState('23:30');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [quality, setQuality] = useState<number | null>(null);
  const [napMinutes, setNapMinutes] = useState(20);
  const [correlation, setCorrelation] = useState(() => sleepTrainingCorrelation(30));

  useFocusEffect(
    useCallback(() => {
      load(date);
      const row = sleepForDate(date);
      setMode(row?.bedtime && row?.wakeTime ? 'range' : 'quick');
      setHours(row?.hours ?? 8); setQuality(row?.quality ?? null);
      setBedtime(row?.bedtime ?? '23:30'); setWakeTime(row?.wakeTime ?? '07:00');
      setCorrelation(sleepTrainingCorrelation(30));
    }, [load, date])
  );

  const rangeMins = rangeMinutes(bedtime, wakeTime);
  const effectiveHours = mode === 'range' && rangeMins != null ? minutesToHours(rangeMins) : hours;

  const save = () => {
    try { logSleep({ date, hours: effectiveHours, quality, ...(mode === 'range' ? { bedtime, wakeTime } : {}) }); load(date); }
    catch (e) { Alert.alert('Check sleep', e instanceof Error ? e.message : 'Unable to save.'); }
    setCorrelation(sleepTrainingCorrelation(30));
  };

  const assessment = assessNight(effectiveHours);
  const perfPct = summary ? Math.round(summary.performanceFactor * 100) : 100;

  return (
    <Screen>
      <PageHero icon="sleep.moon" color={theme.colors.mindbody} title="Sleep" />

      <LogDatePicker date={date} onChange={setDate} />
      <Text variant="caption" color="textMuted">Choose the day you woke up. Past entries can be corrected here.</Text>
      {lastNight != null && <Button title="Delete this sleep log" variant="ghost" onPress={() => Alert.alert('Delete this log?', date, [
        { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { const row = sleepForDate(date); if (row) deleteSleep(row.id); load(date); } }
      ])} />}
      {/* Log selected night */}
      <Card style={{ gap: theme.spacing.md }}>
        <Text variant="h3">How did you sleep?</Text>
        <SegmentedControl
          options={[
            { value: 'quick', label: 'Quick hours' },
            { value: 'range', label: 'Bedtime → wake' },
          ]}
          value={mode}
          onChange={setMode}
          accent={theme.colors.mindbody}
        />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text variant="display" style={{ color: theme.colors.mindbody }}>
            {mode === 'range' && rangeMins != null ? minutesToHM(rangeMins) : `${hours}h`}
          </Text>
          <Text variant="caption" color={assessment.status === 'optimal' ? 'success' : 'warning'}>
            {mode === 'range' && rangeMins == null ? 'Enter times as HH:MM' : assessment.label}
          </Text>
        </View>

        {mode === 'quick' ? (
          <Row gap={6} style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            {HOUR_OPTIONS.map((h) => (
              <Pressable key={h} onPress={() => setHours(h)}>
                <View
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                    borderRadius: theme.radius.md,
                    backgroundColor: hours === h ? theme.colors.mindbody : theme.colors.surfaceAlt,
                  }}
                >
                  <Text variant="label" color={hours === h ? '#fff' : theme.colors.textMuted}>
                    {h}h
                  </Text>
                </View>
              </Pressable>
            ))}
          </Row>
        ) : (
          <Row>
            <View style={{ flex: 1 }}>
              <Input label="Bedtime" value={bedtime} onChangeText={setBedtime} placeholder="23:30" keyboardType="numbers-and-punctuation" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Wake time" value={wakeTime} onChangeText={setWakeTime} placeholder="07:00" keyboardType="numbers-and-punctuation" />
            </View>
          </Row>
        )}
        <View>
          <Text variant="label" color="textMuted" style={{ marginBottom: 6 }}>Quality</Text>
          <Row style={{ justifyContent: 'space-between' }}>
            {SLEEP_QUALITY_LABELS.map((label, i) => (
              <Pressable key={i} onPress={() => setQuality(i + 1)} style={{ alignItems: 'center', flex: 1 }}>
                <Icon
                  icon="sleep.quality"
                  size={22}
                  color={quality === i + 1 ? theme.colors.mindbody : theme.colors.surfaceAlt}
                />
                <Text variant="caption" color={quality === i + 1 ? 'text' : 'textFaint'} style={{ fontSize: 12 }}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </Row>
        </View>
        <Button
          title="Save sleep log"
          icon="core.check"
          color={theme.colors.mindbody}
          onPress={save}
          disabled={mode === 'range' && rangeMins == null}
        />
      </Card>

      {/* Naps (daytime) */}
      <Card style={{ gap: theme.spacing.md }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Row gap={8} style={{ alignItems: 'center' }}>
            <Icon icon="sleep.bed" size={18} color={theme.colors.info} />
            <Text variant="h3">Naps on selected date</Text>
          </Row>
          {napMinutesToday > 0 && (
            <Text variant="bodyStrong" color={theme.colors.info}>
              {minutesToHM(napMinutesToday)} total
            </Text>
          )}
        </Row>
        <Text variant="caption" color="textMuted">
          {napAdvice(summary?.lastNight ?? null, new Date().getHours())}
        </Text>
        {summary && summary.napCreditToday > 0 && (
          <Text variant="caption" color={theme.colors.info}>
            Today's naps are worth about {minutesToHM(summary.napCreditToday)} of night sleep — total rest{' '}
            {summary.restToday != null ? `${summary.restToday}h` : '—'}.
          </Text>
        )}
        <Row gap={6} style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          {NAP_OPTIONS.map((m) => (
            <Pressable key={m} onPress={() => setNapMinutes(m)}>
              <View
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: theme.radius.md,
                  backgroundColor: napMinutes === m ? theme.colors.info : theme.colors.surfaceAlt,
                }}
              >
                <Text variant="label" color={napMinutes === m ? '#fff' : theme.colors.textMuted}>
                  {m}m
                </Text>
              </View>
            </Pressable>
          ))}
        </Row>
        <Button
          title={`Add ${napMinutes}-min nap`}
          icon="core.add"
          variant="secondary"
          onPress={() => (() => { logNap({ date, minutes: napMinutes }); load(date); })()}
        />
        {naps.length > 0 && (
          <View style={{ gap: 6 }}>
            {naps.map((n) => (
              <Row key={n.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Row gap={8} style={{ alignItems: 'center', flex: 1 }}>
                  <Icon icon="sleep.moon" size={14} color={theme.colors.textFaint} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body">
                      {minutesToHM(n.minutes)}
                      {n.startTime ? ` · ${n.startTime}` : ''}
                    </Text>
                    {(() => {
                      const v = napValue({ minutes: n.minutes, startTime: n.startTime }, { nightHours: summary?.lastNight ?? null });
                      return (
                        <Text variant="caption" color="textFaint">
                          {NAP_BAND_META[v.band].label} · {v.netMin > 0 ? `worth ~${v.netMin} min of night sleep` : 'no recovery credit at that hour'}
                          {v.inertiaMin > 0 ? ` · ~${v.inertiaMin} min groggy on waking` : ''}
                          {v.nightCostMin > 0 ? ` · costs ~${v.nightCostMin} min tonight` : ''}
                        </Text>
                      );
                    })()}
                  </View>
                </Row>
                <Pressable onPress={() => (() => { removeNap(n.id); load(date); })()} hitSlop={8}>
                  <Icon icon="core.close" size={16} color={theme.colors.textFaint} />
                </Pressable>
              </Row>
            ))}
          </View>
        )}
      </Card>

      {/* Summary */}
      {summary && (
        <>
          <Row>
            <StatTile icon="sleep.bed" label="Nights (7d)" value={summary.avg7d != null ? `${summary.avg7d}h` : '—'} sub="night sleep only" accent={theme.colors.mindbody} />
            <StatTile icon="sleep.moon" label="Rest (7d)" value={summary.avgRest7d != null ? `${summary.avgRest7d}h` : '—'} sub="naps counted" accent={theme.colors.info} />
            <StatTile icon="sleep.debt" label="Sleep debt" value={`${summary.debt7d}h`} sub="vs 8h target" accent={theme.colors.warning} />
            <StatTile icon="stats.progression" label="Readiness" value={`${perfPct}%`} sub="performance" accent={perfPct >= 95 ? theme.colors.success : theme.colors.warning} />
          </Row>

          <SectionHeader title="Last 7 Nights" />
          <Card style={{ gap: 8 }}>
            <BarChart
              data={summary.restSeries.map((d) => ({ label: d.date.slice(8), value: d.hours }))}
              color={theme.colors.mindbody}
              valueFormat={(v) => (v > 0 ? `${v}` : '')}
            />
            <Text variant="caption" color="textFaint">
              Total rest per day — night sleep with each day's nap credit added on top.
            </Text>
          </Card>
        </>
      )}

      {/* Correlation with training */}
      {(correlation.goodSleepAvgSessionCal !== null || correlation.poorSleepAvgSessionCal !== null) && (
        <>
          <SectionHeader title="Sleep vs Your Training" />
          <Card style={{ gap: 10 }}>
            <Text variant="caption" color="textMuted">
              Average session calories on the days after good vs poor sleep — from your own logs.
            </Text>
            {correlation.goodSleepAvgSessionCal !== null && (
              <Row style={{ justifyContent: 'space-between' }}>
                <Row gap={8} style={{ alignItems: 'center' }}>
                  <Icon icon="sleep.quality" size={16} color={theme.colors.success} />
                  <Text variant="body">After ≥7h sleep</Text>
                </Row>
                <Text variant="bodyStrong">{correlation.goodSleepAvgSessionCal} kcal</Text>
              </Row>
            )}
            {correlation.poorSleepAvgSessionCal !== null && (
              <>
                <Divider />
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row gap={8} style={{ alignItems: 'center' }}>
                    <Icon icon="sleep.debt" size={16} color={theme.colors.warning} />
                    <Text variant="body">After &lt;6h sleep</Text>
                  </Row>
                  <Text variant="bodyStrong">{correlation.poorSleepAvgSessionCal} kcal</Text>
                </Row>
              </>
            )}
          </Card>
        </>
      )}

      <Text variant="caption" color="textFaint" center>
        Sleep is your #1 recovery lever — it drives strength, fat loss and mood more than almost
        anything else you track.
      </Text>
    </Screen>
  );
}
