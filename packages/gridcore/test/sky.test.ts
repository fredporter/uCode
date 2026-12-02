import { describe, expect, it } from 'vitest'
import {
  dayOfYear,
  hourAngleDeg,
  moonAgeDays,
  moonIlluminatedFraction,
  moonPhaseName,
  planetReports,
  skyAt,
  sunAltitudeDeg,
  sunAzimuthDeg,
  sunDeclinationDeg,
} from '../src/world/sky'
import { parsePlaceRef } from '../src/world/place-ref'

const LONDON = 51.5074

describe('time and the sun', () => {
  it('counts days from the start of the UTC year', () => {
    expect(dayOfYear(new Date('2026-01-01T00:00:00Z'))).toBe(1)
    expect(dayOfYear(new Date('2026-12-31T12:00:00Z'))).toBeCloseTo(365.5, 6)
  })

  it('puts the declination at zero on the equinoxes and ±obliquity on the solstices', () => {
    expect(Math.abs(sunDeclinationDeg(new Date('2026-03-20T12:00:00Z')))).toBeLessThan(1.5)
    expect(sunDeclinationDeg(new Date('2026-06-21T12:00:00Z'))).toBeCloseTo(23.44, 0)
    expect(sunDeclinationDeg(new Date('2026-12-21T12:00:00Z'))).toBeCloseTo(-23.44, 0)
  })

  it('puts the hour angle at zero at local noon and ±180 at midnight', () => {
    expect(hourAngleDeg(0, new Date('2026-06-21T12:00:00Z'))).toBeCloseTo(0, 6)
    expect(hourAngleDeg(0, new Date('2026-06-21T00:00:00Z'))).toBeCloseTo(-180, 6)
    // 90° east means the sun is overhead at 06:00 UTC.
    expect(hourAngleDeg(90, new Date('2026-06-21T06:00:00Z'))).toBeCloseTo(0, 6)
  })

  it('gives the textbook noon altitudes', () => {
    const equinox = new Date('2026-03-20T12:00:00Z')
    const equator = sunAltitudeDeg(0, sunDeclinationDeg(equinox), hourAngleDeg(0, equinox))
    expect(equator).toBeGreaterThan(88)

    const winter = new Date('2026-12-21T12:00:00Z')
    const london = sunAltitudeDeg(LONDON, sunDeclinationDeg(winter), hourAngleDeg(0, winter))
    expect(london).toBeGreaterThan(14)
    expect(london).toBeLessThan(16)

    // Midday sun in the Arctic summer: the altitude is the declination itself.
    const june = new Date('2026-06-21T12:00:00Z')
    const pole = sunAltitudeDeg(90, sunDeclinationDeg(june), hourAngleDeg(0, june))
    expect(pole).toBeCloseTo(23.44, 0)
  })

  it('puts the noon sun due south in the north, due north in the south', () => {
    const winter = new Date('2026-12-21T12:00:00Z')
    const declination = sunDeclinationDeg(winter)
    const north = sunAzimuthDeg(LONDON, declination, 15, hourAngleDeg(0, winter))
    expect(north).toBeCloseTo(180, 0)
    const south = sunAzimuthDeg(-33.9, declination, 79, hourAngleDeg(0, winter))
    expect(south < 1 || south > 359).toBe(true)
  })
})

describe('the moon', () => {
  it('is new at the epoch and full half a synodic month later', () => {
    const epoch = new Date(Date.UTC(2000, 0, 6, 18, 14))
    expect(moonAgeDays(epoch)).toBeCloseTo(0, 6)
    expect(moonIlluminatedFraction(moonAgeDays(epoch))).toBeCloseTo(0, 6)
    expect(moonPhaseName(moonAgeDays(epoch))).toBe('new')

    const full = new Date(epoch.getTime() + 14.765 * 86_400_000)
    expect(moonIlluminatedFraction(moonAgeDays(full))).toBeCloseTo(1, 3)
    expect(moonPhaseName(moonAgeDays(full))).toBe('full')
  })

  it('names the quarters at a quarter and three quarters', () => {
    expect(moonPhaseName(29.530588 * 0.25)).toBe('first quarter')
    expect(moonPhaseName(29.530588 * 0.75)).toBe('last quarter')
    expect(moonPhaseName(29.530588 * 0.125)).toBe('waxing crescent')
  })
})

describe('planets, and what the dataset does not say', () => {
  it('derives the orbital period from the semi-major axis', () => {
    const [earth, mars, jupiter] = planetReports([
      { name: 'Earth', semiMajorAxisAu: 1 },
      { name: 'Mars', semiMajorAxisAu: 1.524 },
      { name: 'Jupiter', semiMajorAxisAu: 5.203 },
    ])
    expect(earth.orbitalPeriodYears).toBeCloseTo(1, 3)
    expect(mars.orbitalPeriodYears).toBeCloseTo(1.881, 2)
    // Kepler's circular form gives 11.868 where the real orbit is 11.862: the gap is Jupiter's
    // eccentricity, not an arithmetic error, so the assertion is loose by exactly that much.
    expect(jupiter.orbitalPeriodYears).toBeCloseTo(11.868, 2)
    // Honest about the gap rather than inventing a longitude.
    expect(jupiter.position).toMatch(/orbital elements/)
  })

  it('skips a body with no orbit, rather than reporting a zero', () => {
    expect(planetReports([{ name: 'Milky Way' }])).toEqual([])
  })
})

describe('the observer frame', () => {
  it('reads the position from the place and echoes the supplied time', () => {
    const place = parsePlaceRef('EARTH:SUR:L200-1')!
    const time = new Date('2026-06-21T12:00:00Z')
    const sky = skyAt({ place, time })
    // Quadrant '1' is the north-east quarter: its centre is 45° north, 90° east.
    expect(sky.place.latitude).toBeCloseTo(45, 6)
    expect(sky.place.longitude).toBeCloseTo(90, 6)
    expect(sky.at).toBe(time.toISOString())
    expect(sky.sun.isDay).toBe(true)
    expect(sky.place.cell.col).toBeGreaterThan(0)
  })

  it('is a pure function of the place and the host clock', () => {
    const place = parsePlaceRef('EARTH:SUR:L200-2')!
    const time = new Date('2026-12-21T02:00:00Z')
    expect(skyAt({ place, time })).toEqual(skyAt({ place, time }))
    const later = skyAt({ place, time: new Date(time.getTime() + 6 * 3_600_000) })
    expect(later.at).not.toBe(skyAt({ place, time }).at)
    expect(later.sun.altitudeDeg).not.toBeCloseTo(skyAt({ place, time }).sun.altitudeDeg, 2)
  })

  it('decodes inside a tile when one is supplied', () => {
    const place = parsePlaceRef('EARTH:SUR:L300-2')!
    const extent = { lonMin: 110, lonMax: 155, latMin: -45, latMax: -10 }
    const sky = skyAt({ place, time: new Date('2026-06-21T12:00:00Z'), extent })
    expect(sky.place.longitude).toBeGreaterThanOrEqual(110)
    expect(sky.place.longitude).toBeLessThanOrEqual(155)
  })
})
