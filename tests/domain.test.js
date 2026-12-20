import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journey, business, summarize } from '../src/domain.js';
import { FACTORS } from '../src/factors.js';
const base = { people: 10, legs: [{ mode: 'bts', km: 5, trips: 2 }] };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
test('BTS converts operator grams to kg and uses return distance', () =>
  near(journey(base).totalKg, 3.421));
test('MRT converts tonnes to kg', () =>
  near(journey({ people: 1, legs: [{ mode: 'mrt', km: 10, trips: 1 }] }).totalKg, 0.86));
test('bus proxy factor', () =>
  near(journey({ people: 10, legs: [{ mode: 'bus', km: 5, trips: 1 }] }).totalKg, 5.0755));
test('car divides vehicle factor by actual occupancy', () =>
  near(
    journey({ people: 4, legs: [{ mode: 'car', km: 10, trips: 2, occupancy: 4 }] }).totalKg,
    3.345,
  ));
test('multi-leg people not counted twice', () => {
  const j = journey({ ...base, legs: [...base.legs, { mode: 'walk', km: 1, trips: 2 }] });
  const s = summarize([j], [], null);
  assert.equal(s.people, 10);
  near(s.kg, 3.421);
  assert.equal(s.byMode.walk.passengerKm, 20);
});
test('custom source and factor persisted', () => {
  const j = journey({
    people: 2,
    legs: [{ mode: 'bus', km: 5, trips: 2, customFactor: 0.2, customSource: 'Local study 2025' }],
  });
  assert.equal(j.totalKg, 4);
  assert.equal(j.legs[0].factor.source, 'Local study 2025');
});
test('no data is unknown, not zero', () => {
  const s = summarize([], [], null);
  assert.equal(s.kg, null);
  assert.equal(s.kgPerPerson, null);
  assert.equal(s.business, null);
});
test('invalid people and legs rejected', () => {
  for (const x of [-1, 0, 1.5, '5', NaN, Infinity]) {
    assert.throws(() => journey({ ...base, people: x }));
  }
  for (const l of [
    { mode: 'unknown', km: 1, trips: 1 },
    { mode: 'bts', km: -1, trips: 1 },
    { mode: 'bts', km: 1, trips: 3 },
    { mode: 'car', km: 1, trips: 1, occupancy: 0 },
    { mode: 'bus', km: 1, trips: 1, customFactor: 1 },
    { mode: 'bus', km: 1, trips: 1, customFactor: -1, customSource: 'x' },
  ]) {
    assert.throws(() => journey({ people: 1, legs: [l] }));
  }
});
test('business uses cents and null for unknown denominator', () => {
  let s = summarize([], [], business({ revenue: 10.1, cost: 0.2, visitors: 0 }));
  near(s.business.net, 9.9);
  assert.equal(s.business.netPerVisitor, null);
});
test('manual and vision remain separate', () =>
  assert.deepEqual(
    summarize(
      [],
      [
        { source: 'manual', count: 100 },
        { source: 'vision', count: 90 },
      ],
      null,
    ).counts,
    { manual: 100, vision: 90 },
  ));
test('factor units explicit', () => {
  assert.equal(FACTORS.car.unit, 'vehicle-km');
  assert.equal(FACTORS.bts.unit, 'passenger-km');
});

test('Thai diesel bus uses fuel factor and occupancy, not full capacity', () =>
  near(
    journey({ people: 10, legs: [{ mode: 'bus_diesel', km: 5, trips: 2, occupancy: 20 }] }).totalKg,
    (100 * (2.7406 / 2.85)) / 20,
  ));

test('break-even percent is computed, unknown when cost is zero', () => {
  const percent = (cost) =>
    summarize([], [], business({ revenue: 150, cost, visitors: 0 })).business.breakEvenPercent;
  near(percent(100), 150);
  assert.equal(percent(0), null);
});
