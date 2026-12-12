import { describe, expect, it } from 'vitest'
import {
  cursorAccessibleText,
  liveStatusAttributes,
  mediaPrefersReducedMotion,
  regionAccessibleName,
  resolveMotionPolicy,
  teletextPageStatusText,
} from '../src/interaction/accessibility'

describe('F5 accessibility policy', () => {
  it('resolves reduced motion from explicit preference and media', () => {
    expect(resolveMotionPolicy('reduced', false).reducedMotion).toBe(true)
    expect(resolveMotionPolicy('reduced', false).allowBlinkTimer).toBe(false)
    expect(resolveMotionPolicy('reduced', false).allowAnimationPlayback).toBe(false)
    expect(resolveMotionPolicy('auto', true).reducedMotion).toBe(true)
    expect(resolveMotionPolicy('auto', false).reducedMotion).toBe(false)
    expect(resolveMotionPolicy('no-preference', true).reducedMotion).toBe(false)
    expect(resolveMotionPolicy('no-preference', true).allowBlinkTimer).toBe(true)
    expect(resolveMotionPolicy().reducedMotion).toBe(false)
  })

  it('reads media safely when unavailable or throwing', () => {
    expect(mediaPrefersReducedMotion(() => ({ matches: true }))).toBe(true)
    expect(mediaPrefersReducedMotion(() => ({ matches: false }))).toBe(false)
    expect(mediaPrefersReducedMotion(() => null)).toBe(false)
    expect(mediaPrefersReducedMotion(() => undefined)).toBe(false)
    expect(mediaPrefersReducedMotion(() => { throw new Error('no media') })).toBe(false)
  })

  it('builds region names with state and detail', () => {
    expect(regionAccessibleName('News')).toBe('News')
    expect(regionAccessibleName('News', 'page 100')).toBe('News, page 100')
    expect(regionAccessibleName('News', undefined, { selected: true })).toBe('News, selected')
    expect(regionAccessibleName('News', undefined, { disabled: true })).toBe('News, disabled')
    expect(regionAccessibleName('  News  ', ' page 100 ', { selected: true, disabled: true })).toBe('News, selected, disabled, page 100')
    expect(regionAccessibleName('', 'page 100')).toBe('page 100')
  })

  it('builds cursor and teletext status text', () => {
    expect(cursorAccessibleText('Pixel', 1, 2)).toBe('Pixel editor canvas. Cursor at 1,2.')
    expect(cursorAccessibleText('Grid', 0, 0)).toBe('Grid editor canvas. Cursor at 0,0.')
    expect(teletextPageStatusText(100, 'ready')).toBe('Teletext page 100, ready.')
  })

  it('live status attributes are polite by default and atomic', () => {
    expect(liveStatusAttributes()).toEqual({ role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' })
    expect(liveStatusAttributes('assertive')['aria-live']).toBe('assertive')
  })
})
