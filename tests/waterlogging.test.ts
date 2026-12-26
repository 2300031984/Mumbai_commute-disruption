import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SEVERITY_LEVELS, usableHotspots, waterloggingHotspots, type WaterloggingHotspot } from '../src/data/waterloggingHotspots';
import { assessWaterloggingRisk, combinedMultiplier, MAX_MULTIPLIER } from '../src/services/waterloggingRisk';
import { analyzeCommuteClient, analyzeCommuteLocal } from '../src/services/commuteAnalyzer';
import { WaterloggingLayer } from '../src/components/WaterloggingLayer';

const base = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM', advisories_text: 'none from 01:00 AM to 02:00 AM' };
const spot = (severity: WaterloggingHotspot['severity'], id: string = severity): WaterloggingHotspot =>
  ({ ...waterloggingHotspots[0], id, severity });
const best = (result: ReturnType<typeof analyzeCommuteLocal>) => result.timeShifts.find(t => t.isBestWindow)!;

test('hotspot data is complete, unique and placeable', () => {
  assert.equal(usableHotspots().length, waterloggingHotspots.length);
  for (const h of waterloggingHotspots) {
    assert.ok(h.name && h.description && h.stations.length && h.anchor, h.id);
    assert.ok(SEVERITY_LEVELS[h.severity], h.id);
    assert.ok(h.latitude > 18.8 && h.latitude < 19.4 && h.longitude > 72.7 && h.longitude < 73.1, h.id);
  }
});

test('invalid and duplicate entries are ignored', () => {
  const bad = [spot('low'), spot('high', 'low'), { ...spot('high'), latitude: NaN }, { ...spot('high', 'x'), severity: 'extreme' as never }];
  assert.equal(usableHotspots(bad).length, 1);
});

test('Rain Mode off leaves the result identical', () => {
  assert.deepEqual(analyzeCommuteLocal({ ...base, rain_mode: false }), analyzeCommuteLocal(base));
});

test('higher severity means more delay and an earlier departure', () => {
  const run = (severity: WaterloggingHotspot['severity']) => analyzeCommuteLocal({ ...base, rain_mode: true, hotspots: [spot(severity)] });
  const low = run('low'), high = run('critical');
  assert.ok(high.monsoon!.addedDelayMins > low.monsoon!.addedDelayMins);
  assert.ok(best(high).offsetMinutes < best(low).offsetMinutes);
  assert.ok(best(low).offsetMinutes < best(analyzeCommuteLocal(base)).offsetMinutes);
  assert.equal(high.timeShifts.filter(t => t.isBestWindow).length, 1);
});

test('advisory delay is scaled by the multiplier and BEST times are untouched', () => {
  const input = { ...base, advisories_text: '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.' };
  const dry = analyzeCommuteLocal(input), wet = analyzeCommuteLocal({ ...input, rain_mode: true });
  assert.equal(wet.verdict, 'REROUTE NEEDED');
  assert.equal(wet.estimatedDelay, '+58m'); // (25 + 10) * 1.65
  assert.deepEqual(wet.reroutes.filter(r => r.type === 'BEST'), dry.reroutes.filter(r => r.type === 'BEST'));
});

test('only trips that travel past a hotspot are penalised', () => {
  assert.equal(assessWaterloggingRisk('Kurla', 'Thane', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Churchgate', 'Bandra', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Nowhere', 'CSMT', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Bhandup', 'CSMT', 'BEST').hotspots.length, 0);
});

test('parallel lines are not added together', () => {
  assert.equal(assessWaterloggingRisk('CSMT', 'Kurla', 'All').multiplier, 1.65);
});

test('road underpasses affect access but not train running', () => {
  const result = analyzeCommuteLocal({ ...base, origin: 'Dadar', destination: 'Andheri', rain_mode: true });
  assert.deepEqual(result.monsoon!.hotspots.map(h => h.id), ['andheri-subway']);
  assert.equal(result.monsoon!.affectsRail, false);
  assert.ok(result.schedules.every(row => row.status !== 'Delayed'));
});

test('many hotspots stay bounded and each id counts once', () => {
  const many = Array.from({ length: 20 }, (_, i) => spot('critical', `c${i}`));
  assert.equal(combinedMultiplier(many), MAX_MULTIPLIER);
  assert.equal(assessWaterloggingRisk('Bhandup', 'CSMT', 'All', [spot('high'), spot('high')]).multiplier, 1.4);
});

test('an empty dataset does not change the recommendation', () => {
  const result = analyzeCommuteLocal({ ...base, rain_mode: true, hotspots: [] });
  assert.deepEqual(result.timeShifts, analyzeCommuteLocal(base).timeShifts);
  assert.equal(result.monsoon!.addedDelayMins, 0);
});

test('falls back locally when a backend ignores Rain Mode', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = (async () => new Response('{}')) as typeof fetch;
  const result = await analyzeCommuteClient({ origin: 'Bhandup', destination: 'CSMT', travelTime: '12:30 PM', bufferMinutes: 30, modeFilter: 'All', advisoriesText: '', tone: 'casual', useBackend: true, backendBaseUrl: '', rainMode: true });
  assert.equal(result.engineMode, 'fallback');
  assert.ok(result.monsoon);
});

test('the map layer renders one marker per hotspot', () => {
  const markup = renderToStaticMarkup(React.createElement('svg', null, React.createElement(WaterloggingLayer, { selectedId: null, onSelect: () => {} })));
  assert.equal(markup.match(/data-hotspot=/g)?.length, waterloggingHotspots.length);
});
