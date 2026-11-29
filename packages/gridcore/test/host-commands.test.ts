import { describe, expect, it } from 'vitest'
import { isHostCommand, parseHostCommand } from '../src/terminal/host-commands'

describe('host command ownership', () => {
  it('recognises the four host verbs', () => {
    expect(parseHostCommand('LIBRARY.LIST')).toEqual({ kind: 'library.list' })
    expect(parseHostCommand('library.run basic-lab')).toEqual({
      kind: 'library.run',
      titleId: 'basic-lab',
    })
    expect(parseHostCommand('TELETEXT.OPEN 103')).toEqual({
      kind: 'teletext.open',
      page: 103,
    })
    expect(parseHostCommand('SONIC DEPOT STATUS')).toEqual({
      kind: 'sonic',
      line: 'SONIC DEPOT STATUS',
    })
  })

  it('leaves BASIC verbs and numbered lines to the interpreter', () => {
    for (const line of [
      'RUN',
      'LOAD "PROG"',
      'LIST',
      'LIST 10,20',
      'SAVE "P"',
      '10 PRINT "HELLO"',
      '20 PRINT 2+2',
      'PRINT 2+2',
      '',
      '   ',
    ]) {
      expect(parseHostCommand(line)).toBeNull()
      expect(isHostCommand(line)).toBe(false)
    }
  })

  it('rejects malformed host commands instead of guessing', () => {
    for (const line of [
      'LIBRARY.LIST extra',
      'LIBRARY.RUN',
      'LIBRARY.RUN ../../etc',
      'LIBRARY.RUN Two Words',
      'TELETEXT.OPEN',
      'TELETEXT.OPEN 99',
      'TELETEXT.OPEN 900',
      'TELETEXT.OPEN 10',
      'TELETEXT.OPEN abc',
    ]) {
      expect(parseHostCommand(line)).toBeNull()
    }
  })

  it('is case-insensitive but preserves the id', () => {
    expect(parseHostCommand('library.LIST')).toEqual({ kind: 'library.list' })
    expect(parseHostCommand('teletext.open 600')).toEqual({
      kind: 'teletext.open',
      page: 600,
    })
    expect(parseHostCommand('LIBRARY.RUN NETHAck')).toEqual({
      kind: 'library.run',
      titleId: 'nethack',
    })
  })
})
