import { FACTORS } from './factors.js';

/** An input problem, reported to the client with an HTTP status. */
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function number(value, name, min = 0, max = 1e9, integer = false) {
  const isValid =
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!integer || Number.isSafeInteger(value));
  if (!isValid) {
    const kind = integer ? 'an integer' : 'a number';
    throw new InputError(`${name} must be ${kind} between ${min} and ${max}`);
  }
  return value;
}

export function text(value, name, maxLength = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new InputError(`${name} is required (max ${maxLength} characters)`);
  }
  return value.trim();
}

export function dataset(value) {
  if (!['demo', 'live'].includes(value)) {
    throw new InputError('dataset must be demo or live');
  }
  return value;
}

export function id(value) {
  const trimmed = text(value, 'id', 100);
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    throw new InputError('Invalid id');
  }
  return trimmed;
}

/** Returns the default factor, or a documented factor supplied by the user. */
function emissionFactor(leg) {
  const defaultFactor = FACTORS[leg.mode];
  if (leg.customFactor === undefined) {
    return defaultFactor;
  }
  return {
    ...defaultFactor,
    value: number(leg.customFactor, 'custom factor', 0, 100),
    source: text(leg.customSource, 'custom factor source', 300),
    year: 'User supplied',
    url: '',
    note: 'User-supplied factor; not independently verified.',
  };
}

/** Validates one leg and calculates its emissions for the whole group. */
function journeyLeg(leg, index, people) {
  if (!leg || typeof leg !== 'object') {
    throw new InputError('Invalid leg');
  }
  const { mode } = leg;
  if (typeof mode !== 'string' || !Object.hasOwn(FACTORS, mode)) {
    throw new InputError('Unsupported transport mode');
  }

  const km = number(leg.km, `leg ${index + 1} distance`, 0.01, 10000);
  const trips = number(leg.trips, `leg ${index + 1} trips`, 1, 2, true);
  const factor = emissionFactor(leg);

  let occupancy = 1;
  if (factor.unit === 'vehicle-km') {
    const seats = mode === 'bus_diesel' ? 150 : 8;
    occupancy = number(leg.occupancy, 'vehicle occupancy', 1, seats, true);
  }

  const passengerKm = people * km * trips;
  const kg = (passengerKm * factor.value) / occupancy;
  return { mode, km, trips, occupancy, factor, passengerKm, kg };
}

export function journey(body) {
  const people = number(body.people, 'people', 1, 100000, true);
  if (!Array.isArray(body.legs) || body.legs.length < 1 || body.legs.length > 12) {
    throw new InputError('Provide 1–12 journey legs');
  }
  const legs = body.legs.map((leg, index) => journeyLeg(leg, index, people));
  const totalKg = legs.reduce((sum, leg) => sum + leg.kg, 0);
  return { people, legs, totalKg };
}

/** Stores money as whole satang to avoid rounding drift. */
export function business(body) {
  if (body.surveyComparable !== undefined && typeof body.surveyComparable !== 'boolean')
    throw new InputError('surveyComparable must be boolean');
  return {
    revenueCents: Math.round(number(body.revenue, 'revenue', 0, 1e9) * 100),
    costCents: Math.round(number(body.cost, 'cost', 0, 1e9) * 100),
    visitors: number(body.visitors, 'verified attendance denominator', 0, 1e7, true),
    surveyComparable: body.surveyComparable === true,
  };
}

function economics(finances) {
  if (!finances) {
    return null;
  }
  const { revenueCents, costCents, visitors } = finances;
  const net = (revenueCents - costCents) / 100;
  const cost = costCents / 100;
  return {
    revenue: revenueCents / 100,
    cost,
    net,
    visitors,
    surveyComparable: finances.surveyComparable === true,
    breakEvenPercent: costCents ? (revenueCents / costCents) * 100 : null,
    netPerVisitor: visitors ? net / visitors : null,
    costPerVisitor: visitors ? cost / visitors : null,
  };
}

export function summarize(journeys, batches, finances) {
  const people = journeys.reduce((sum, item) => sum + item.people, 0);
  const kg = journeys.reduce((sum, item) => sum + item.totalKg, 0);

  const byMode = Object.fromEntries(
    Object.keys(FACTORS).map((mode) => [mode, { passengerKm: 0, kg: 0 }]),
  );
  for (const leg of journeys.flatMap((item) => item.legs)) {
    byMode[leg.mode].kg += leg.kg;
    byMode[leg.mode].passengerKm += leg.passengerKm;
  }

  const counts = { manual: 0, vision: 0 };
  for (const batch of batches) {
    counts[batch.source] += batch.count;
  }

  return {
    people,
    kg: people ? kg : null,
    kgPerPerson: people ? kg / people : null,
    byMode,
    counts,
    business: economics(finances),
  };
}

/** Calendar dates are locale-independent ISO dates. */
export function eventInput(body) {
  const name = text(body.name, 'event name', 100);
  const venue = body.venue === '' || body.venue === undefined ? '' : text(body.venue, 'venue', 120);
  function date(value) {
    if (value === '' || value === undefined) return '';
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new InputError('Date must be YYYY-MM-DD');
    const ms = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value)
      throw new InputError('Invalid calendar date');
    return value;
  }
  const start = date(body.start),
    end = date(body.end);
  if (start && end && end < start) throw new InputError('End date must not precede start date');
  if (!['draft', 'active', 'closed'].includes(body.status))
    throw new InputError('Invalid event status');
  return { name, venue, start, end, status: body.status };
}
