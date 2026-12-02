/**
 * The sky, computed from where you are.
 *
 * There is no stored galactic map and no BODY/SKY/GALAXY level: "everything is calculated from your
 * own position" is taken literally. Given a place and the **host's** time — never an internal clock
 * — this returns the sun's altitude, the moon's phase, and what the canonical dataset can say about
 * the planets.
 *
 * Deliberately approximate, and honest about it: the sun uses a mean-solar-time model with no
 * equation of time, good to a fraction of a degree; planets report their orbital period, which is
 * derived from the semi-major axis, but **not** their position, which would need orbital elements
 * the dataset does not carry yet.
 *
 * @see docs/GRID_UNIVERSE_MAP_SPEC.md §5
 */
import type { Extent } from './uid'
import { decodeUid } from './uid'
import type { PlaceRef } from './place-ref'

const DAY_MS = 86_400_000
const OBLIQUITY_DEG = 23.4392911
const SYNODIC_MONTH_DAYS = 29.530588
/** A known new moon, so lunar age is measured from something real. */
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14)

export type MoonPhase =
  | 'new'
  | 'waxing crescent'
  | 'first quarter'
  | 'waxing gibbous'
  | 'full'
  | 'waning gibbous'
  | 'last quarter'
  | 'waning crescent'

export interface PlanetReport {
  name: string
  semiMajorAxisAu: number
  /** Kepler's third law: a^1.5 years for a circular orbit. */
  orbitalPeriodYears: number
  /** Why there is no longitude here. */
  position: 'requires orbital elements the dataset does not carry'
}

export interface SkyReport {
  /** ISO timestamp of the supplied time, echoed so a report is self-describing. */
  at: string
  place: {
    anchor: string; space: string; level: number; uid: string
    latitude: number; longitude: number; cell: { col: number; row: number }
  }
  sun: {
    declinationDeg: number
    hourAngleDeg: number
    altitudeDeg: number
    azimuthDeg: number
    isDay: boolean
  }
  moon: { ageDays: number; illuminatedFraction: number; phase: MoonPhase }
  planets: PlanetReport[]
}

const RAD = Math.PI / 180
const toDegrees = (radians: number) => radians / RAD

/** Fractional day of the UTC year, 1-based on the first of January. */
export function dayOfYear(time: Date): number {
  const start = Date.UTC(time.getUTCFullYear(), 0, 1)
  return (time.getTime() - start) / DAY_MS + 1
}

/**
 * Solar declination, to about a third of a degree.
 *
 * The simple cosine form from the day of year: it puts the declination at zero on the equinoxes and
 * at ±obliquity on the solstices, which is all a day/night answer needs.
 */
export function sunDeclinationDeg(time: Date): number {
  return -OBLIQUITY_DEG * Math.cos((2 * Math.PI * (dayOfYear(time) + 10)) / 365.25)
}

/** Mean solar hour angle: -180° at local midnight, 0° at local noon. */
export function hourAngleDeg(longitude: number, time: Date): number {
  const utcHours = time.getUTCHours() + time.getUTCMinutes() / 60 + time.getUTCSeconds() / 3600
  const solarHours = utcHours + longitude / 15
  return (((solarHours - 12) * 15 + 540) % 360) - 180
}

/** Solar altitude above the horizon, in degrees. */
export function sunAltitudeDeg(latitude: number, declinationDeg: number, hourAngle: number): number {
  const sinAltitude =
    Math.sin(latitude * RAD) * Math.sin(declinationDeg * RAD) +
    Math.cos(latitude * RAD) * Math.cos(declinationDeg * RAD) * Math.cos(hourAngle * RAD)
  return toDegrees(Math.asin(Math.max(-1, Math.min(1, sinAltitude))))
}

/**
 * Solar azimuth, measured clockwise from north.
 *
 * The NOAA form: `atan2(sin H, cos H · sin φ − tan δ · cos φ) + 180°`. At local noon that gives
 * 180° in the northern hemisphere — the sun to the south — which the previous two-term form got
 * wrong, and which is easy to check by eye.
 */
export function sunAzimuthDeg(
  latitude: number,
  declinationDeg: number,
  altitudeDeg: number,
  hourAngle: number,
): number {
  const cosHour = Math.cos(hourAngle * RAD)
  const y = Math.sin(hourAngle * RAD)
  const x = cosHour * Math.sin(latitude * RAD) - Math.tan(declinationDeg * RAD) * Math.cos(latitude * RAD)
  if (Math.abs(y) < 1e-12 && Math.abs(x) < 1e-12) return 0
  const azimuth = toDegrees(Math.atan2(y, x)) + 180
  return (azimuth + 360) % 360
}

/** Days since the last new moon, in 0..synodic month. */
export function moonAgeDays(time: Date): number {
  const elapsed = (time.getTime() - NEW_MOON_EPOCH_MS) / DAY_MS
  const age = elapsed % SYNODIC_MONTH_DAYS
  return age < 0 ? age + SYNODIC_MONTH_DAYS : age
}

/** Illuminated fraction of the moon's disc, 0 at new and 1 at full. */
export function moonIlluminatedFraction(ageDays: number): number {
  return (1 - Math.cos((2 * Math.PI * ageDays) / SYNODIC_MONTH_DAYS)) / 2
}

/** Which eighth of the cycle the moon is in. */
export function moonPhaseName(ageDays: number): MoonPhase {
  const eighth = Math.floor(((ageDays % SYNODIC_MONTH_DAYS) / SYNODIC_MONTH_DAYS) * 8 + 0.5) % 8
  return ([
    'new', 'waxing crescent', 'first quarter', 'waxing gibbous',
    'full', 'waning gibbous', 'last quarter', 'waning crescent',
  ] as const)[eighth]
}

/** The planets the canonical dataset describes, with the period their orbit implies. */
export function planetReports(
  planets: ReadonlyArray<{ name: string; semiMajorAxisAu?: number }> = [],
): PlanetReport[] {
  return planets
    .filter(planet => typeof planet.semiMajorAxisAu === 'number')
    .map(planet => ({
      name: planet.name,
      semiMajorAxisAu: planet.semiMajorAxisAu as number,
      orbitalPeriodYears: Math.round((planet.semiMajorAxisAu as number) ** 1.5 * 1000) / 1000,
      position: 'requires orbital elements the dataset does not carry' as const,
    }))
}

/**
 * What is above an observer.
 *
 * `time` is supplied by the caller — the host owns the clock, and this module never reads one.
 * `extent` defaults to the level's L200 globe; pass a tile's bounds for a place inside a body that
 * is tiled rather than mapped once.
 */
export function skyAt(query: {
  place: PlaceRef
  time: Date
  extent?: Extent
  planets?: ReadonlyArray<{ name: string; semiMajorAxisAu?: number }>
}): SkyReport {
  const { place, time } = query
  const decoded = decodeUid(place.uid, { level: place.level, extent: query.extent })
  const latitude = (decoded.bounds.latMin + decoded.bounds.latMax) / 2
  const longitude = (decoded.bounds.lonMin + decoded.bounds.lonMax) / 2

  const declination = sunDeclinationDeg(time)
  const hourAngle = hourAngleDeg(longitude, time)
  const altitude = sunAltitudeDeg(latitude, declination, hourAngle)
  const age = moonAgeDays(time)

  return {
    at: time.toISOString(),
    place: {
      anchor: place.anchor, space: place.space, level: place.level, uid: place.uid,
      latitude, longitude, cell: decoded.cell,
    },
    sun: {
      declinationDeg: declination,
      hourAngleDeg: hourAngle,
      altitudeDeg: altitude,
      azimuthDeg: sunAzimuthDeg(latitude, declination, altitude, hourAngle),
      isDay: altitude > 0,
    },
    moon: {
      ageDays: age,
      illuminatedFraction: moonIlluminatedFraction(age),
      phase: moonPhaseName(age),
    },
    planets: planetReports(query.planets),
  }
}
