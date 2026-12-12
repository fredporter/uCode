/**
 * Curated deterministic sprite/BOB packs (Sprint F4 CP3).
 *
 * Authored 12-row pixel art, distinct from the Teletext mosaic stamps
 * (`BUILTIN_MOSAIC_STAMPS` in teletext/graphics.ts, which stay untouched).
 * BOB frames are separate authored frames — never horizontal mirrors.
 * Review gate: the operator signs off this art in the F4 close-out note;
 * entries are labelled `curated` only where this file supplies the pixels.
 */
export interface CuratedSpritePack {
  id: string
  label: string
  category: string
  preview: string
  rows: string[]
}

export interface CuratedBobPack {
  id: string
  label: string
  category: string
  preview: string
  frames: string[][]
  frameDurationMs: number[]
}

function rowsToBitmap(rows: string[]): { width: number; height: number; pixels: boolean[] } {
  const width = Math.max(0, ...rows.map((r) => r.length))
  const pixels = rows.flatMap((row) => Array.from({ length: width }, (_, x) => row[x] === '#'))
  if (!pixels.some(Boolean)) throw new Error('curated pack art is blank')
  return { width, height: rows.length, pixels }
}

export const CURATED_SPRITES: readonly CuratedSpritePack[] = [
  {
    id: 'compass', label: 'Compass', category: 'navigation', preview: '\u27a9', rows: [
      '....####....',
      '..########..',
      '.##......##.',
      '.#...##...#.',
      '.#..####..#.',
      '.#...##...#.',
      '.#........#.',
      '..########..',
      '....####....',
      '............',
    ],
  },
  {
    id: 'key', label: 'Key', category: 'custom', preview: '\u26bf', rows: [
      '...####.....',
      '..#....#....',
      '.#......#...',
      '.#......#...',
      '..#....#....',
      '...####.####',
      '.......#....',
      '.......##...',
      '.......#....',
      '.......##...',
    ],
  },
  {
    id: 'heart', label: 'Heart', category: 'custom', preview: '\u2764', rows: [
      '.##....##...',
      '##########..',
      '##########..',
      '.########...',
      '..######....',
      '...####.....',
      '....##......',
      '............',
    ],
  },
  {
    id: 'skull', label: 'Skull', category: 'custom', preview: '\u2620', rows: [
      '...####.....',
      '..######....',
      '.########...',
      '.##.##.##...',
      '.########...',
      '..######....',
      '...#..#.....',
      '..##..##....',
    ],
  },
]

export const CURATED_BOBS: readonly CuratedBobPack[] = [
  {
    id: 'walker', label: 'Walker', category: 'navigation', preview: '\u27a4', frameDurationMs: [120, 120, 120],
    frames: [
      ['...####.....', '..#....#....', '..#....#....', '..######....', '...####.....', '..#..#......', '.#....#.....', '#......#....', '............'],
      ['...####.....', '..#....#....', '..#....#....', '..######....', '...####.....', '....##......', '...#..#.....', '..#....#....', '............'],
      ['...####.....', '..#....#....', '..#....#....', '..######....', '...####.....', '.....#..#...', '....#....#..', '...#....#...', '............'],
    ],
  },
  {
    id: 'sunbeam', label: 'Sunbeam', category: 'weather', preview: '\u2600', frameDurationMs: [140, 140, 140],
    frames: [
      ['#....#....#.', '.##########.', '.#..####..#.', '..#....#....', '..########..', '..#....#....', '.#..####..#.', '.##########.', '#....#....#.'],
      ['.#........#.', '..########..', '.#..####..#.', '..#....#....', '..########..', '..#....#....', '.#..####..#.', '..########..', '.#........#.'],
      ['..#......#..', '.##########.', '.#..####..#.', '##.#....#.##', '..########..', '##.#....#.##', '.#..####..#.', '.##########.', '..#......#..'],
    ],
  },
  {
    id: 'puff', label: 'Puff', category: 'weather', preview: '\u2601', frameDurationMs: [160, 160, 160],
    frames: [
      ['....####....', '..########..', '.##########.', '##########..', '##########..', '............', '............', '............', '............'],
      ['.....####...', '...########.', '.##########.', '##########..', '##########..', '............', '............', '............', '............'],
      ['....####....', '..########..', '.##########.', '##########..', '##########..', '.##....##...', '..#....#....', '............', '............'],
    ],
  },
  {
    id: 'banner', label: 'Banner', category: 'map', preview: '\u2691', frameDurationMs: [100, 100, 100],
    frames: [
      ['.#..........', '.#..######..', '.#.#######..', '.#..######..', '.#..........', '.#..........', '.#..........', '............', '............'],
      ['.#..........', '.#..#######.', '.#.########.', '.#..#######.', '.#..........', '.#..........', '.#..........', '............', '............'],
      ['.#..........', '.#..######..', '.#.#######..', '.#..######..', '.#..........', '.#..........', '.#..........', '............', '............'],
    ],
  },
]

export function curatedSpriteBitmap(pack: CuratedSpritePack): { width: number; height: number; pixels: boolean[] } {
  return rowsToBitmap(pack.rows)
}

export function curatedBobFrames(pack: CuratedBobPack): {
  bitmap: { width: number; height: number; pixels: boolean[] }
  frames: Array<{ width: number; height: number; pixels: boolean[] }>
} {
  const frames = pack.frames.map(rowsToBitmap)
  return { bitmap: frames[0], frames }
}
