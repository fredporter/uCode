import { describe, expect, it } from 'vitest'
import { TeletextPageProvider } from '../src/teletext/page-provider'
import type { LibrarySnapshot } from '../src/teletext/library-catalogue'

const snapshot: LibrarySnapshot = {
  schema: 'ucode-library/1',
  generatedAt: '2026-11-24T00:00:00Z',
  depot: { root: '~/Code/Depot', retainedBytes: 1349964, reclaimableBytes: 0 },
  titles: [
    {
      id: 'nanocoder',
      title: 'NanoCoder',
      summary: 'Local coding agent runtime',
      provenance: 'upstream',
      editions: [
        {
          id: 'nanocoder-1.30.0',
          treatment: 'adapted',
          status: 'release',
          mediaPolicy: 'bundled',
          capsules: [
            {
              id: 'nanocoder',
              kind: 'installer',
              version: '1.30.0',
              sha256: 'ba9323207bd2d2b4d5ac9d7c77f08f7c2405415d73e8fe0b8929e7366df6dccc',
              bytes: 1349964,
              verified: true,
            },
          ],
        },
      ],
    },
    {
      id: 'elite',
      title: 'Elite',
      summary: 'Space trading and combat',
      provenance: 'user-media',
      editions: [
        {
          id: 'elite-bbc-example',
          treatment: 'enhanced',
          status: 'research',
          mediaPolicy: 'user-supplied',
          capsules: [],
        },
      ],
    },
  ],
}

describe('TeletextPageProvider software library pages', () => {
  const provider = new TeletextPageProvider(undefined, undefined, snapshot)

  it('renders the library index at 600', () => {
    const page = provider.resolvePage(600)
    expect(page.page).toBe(600)
    expect(page.title).toBe('Software Library')
    expect(page.content.join('\n')).toContain('~/Code/Depot')
    expect(page.content.join('\n')).toContain('NanoCoder [release]')
    expect(page.fasttext[1]).toEqual({ color: 'green', label: 'Library', page: 600 })
  })

  it('renders a title page with edition and capsule evidence', () => {
    const page = provider.resolvePage(601)
    expect(page.page).toBe(601)
    expect(page.title).toBe('NanoCoder')
    const text = page.content.join('\n')
    expect(text).toContain('nanocoder-1.30.0')
    expect(text).toContain('adapted / release / bundled')
    expect(text).toContain('sha ba9323207bd2d2b4')
    expect(text).toContain('ok')
  })

  it('renders a title with user-supplied media honestly', () => {
    const page = provider.resolvePage(602)
    expect(page.title).toBe('Elite')
    expect(page.content.join('\n')).toContain('enhanced / research / user-supplied')
  })

  it('returns not-found beyond the catalogue', () => {
    const page = provider.resolvePage(603)
    expect(page.title).toBe('Page Not Found')
  })

  it('keeps every line inside the 40-column page', () => {
    for (const pageNumber of [600, 601, 602]) {
      for (const line of provider.resolvePage(pageNumber).content) {
        expect(line.length).toBeLessThanOrEqual(40)
      }
    }
  })

  it('states an empty catalogue instead of inventing titles', () => {
    const empty = new TeletextPageProvider()
    const page = empty.resolvePage(600)
    expect(page.content.join('\n')).toContain('No titles catalogued yet')
  })

  it('advertises the library from the main index and full index', () => {
    expect(provider.resolvePage(100).content.join('\n')).toContain('600')
    expect(provider.resolvePage(199).content.join('\n')).toContain('600 — Software Library')
  })
})
