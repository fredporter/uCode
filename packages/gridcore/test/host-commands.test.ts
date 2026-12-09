import { describe, expect, it } from 'vitest'
import {
  HOST_COMMAND_HELP,
  completeHostCommand,
  hostCommandError,
  isHostCommand,
  parseHostCommand,
} from '../src/terminal/host-commands'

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

  it('offers completion candidates for partial host verbs', () => {
    expect(completeHostCommand('')).toEqual([
      'HELP',
      'LIBRARY.LIST',
      'LIBRARY.RUN',
      'TELETEXT.OPEN',
      'SONIC',
    ])
    expect(completeHostCommand('LIBRARY.')).toEqual(['LIBRARY.LIST', 'LIBRARY.RUN'])
    expect(completeHostCommand('LIBRARY.L')).toEqual(['LIBRARY.LIST'])
    expect(completeHostCommand('library.r')).toEqual(['LIBRARY.RUN'])
    expect(completeHostCommand('T')).toEqual(['TELETEXT.OPEN'])
    expect(completeHostCommand('FOO')).toEqual([])
  })

  it('returns an actionable error for malformed or unknown host verbs', () => {
    expect(hostCommandError('LIBRARY.RUN')).toBe('Usage: LIBRARY.RUN <id>')
    expect(hostCommandError('LIBRARY.RUN two words')).toBe('Usage: LIBRARY.RUN <id>')
    expect(hostCommandError('LIBRARY.RUN ../../etc')).toBe(
      'Invalid title id: use a-z, 0-9, dot, dash or underscore.',
    )
    expect(hostCommandError('TELETEXT.OPEN')).toBe('Usage: TELETEXT.OPEN <page>')
    expect(hostCommandError('TELETEXT.OPEN 99')).toBe(
      'TELETEXT.OPEN needs a 3-digit page number from 100 to 899.',
    )
    expect(hostCommandError('LIBRARY.FOO')).toBe(
      'Unknown host command: LIBRARY.FOO. Type HELP for the command list.',
    )
  })

  it('lets valid host commands and plain BASIC pass through untouched', () => {
    expect(hostCommandError('LIBRARY.RUN basic-lab')).toBeNull()
    expect(hostCommandError('LIBRARY.LIST')).toBeNull()
    expect(hostCommandError('TELETEXT.OPEN 600')).toBeNull()
    expect(hostCommandError('SONIC DEPOT STATUS')).toBeNull()
    expect(hostCommandError('RUN')).toBeNull()
    expect(hostCommandError('10 PRINT "HELLO"')).toBeNull()
  })

  it('HELP lists both host and BASIC commands', () => {
    const help = HOST_COMMAND_HELP.join('\n')
    expect(help).toContain('LIBRARY.RUN')
    expect(help).toContain('TELETEXT.OPEN')
    expect(help).toContain('BASIC commands')
    expect(help).toContain('RUN')
    expect(help).toContain('SAVE')
  })
})
