import type { TeletextPage, PageLoader } from './teletext-surface'
import {
  countByStatus,
  emptyLibrarySnapshot,
  formatBytes,
  type LibrarySnapshot,
  type LibraryStatus,
} from './library-catalogue'

// ── Types ─────────────────────────────────────────────────────────

export interface FeedLesson {
  file: string
  title: string
  completeness: number
  level: string
  relevance: number
  topics: string[]
  notes?: string
}

export interface FeedCourse {
  name: string
  description: string
  lessons: FeedLesson[]
}

export interface CourseRegistry {
  version: string
  description: string
  updated: string
  courses: Record<string, FeedLesson[]>
  summary?: Record<string, unknown>
}

export interface VaultConfig {
  vault: {
    path: string
    variables: Record<string, { description: string; file: string | null; examples: string[] }>
    secrets: { description: string; store: string; keys: string[] }
    programs: { path: string; description: string }
    snacks: { path: string; description: string }
    stories: { path: string; description: string }
    assets: { path: string; subdirs: string[] }
    config: { path: string; files: string[] }
  }
}

// ── Default Content (inline, no external deps) ────────────────────

function defaultVaultConfig(): VaultConfig {
  return {
    vault: {
      path: '~/Vault/',
      variables: {
        user: { description: 'User-level variables (persistent)', file: 'variables/user.yaml', examples: ['theme: dark', 'editor_font_size: 14'] },
        global: { description: 'System-wide variables', file: 'variables/global.yaml', examples: ['runtime_version: 2.0'] },
        snack: { description: 'Per-snack container state', file: null, examples: ['level: 3'] },
        system: { description: 'Runtime-only state (not persisted)', file: null, examples: [] },
      },
      secrets: { description: 'Sensitive values (API keys, tokens)', store: 'macOS Keychain / file-encrypted', keys: ['OPENROUTER_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GITHUB_TOKEN'] },
      programs: { path: '~/Code/uCode/programs/', description: 'User .ucode scripts' },
      snacks: { path: '~/Code/.udos/snacks/', description: 'Self-contained program + assets bundles' },
      stories: { path: '~/Vault/Stories/', description: 'Marp story forms' },
      assets: { path: '~/Code/.udos/assets/', subdirs: ['sprites', 'bobs', 'sounds', 'maps'] },
      config: { path: '~/Code/.udos/config/', files: ['ucode.yaml', 'skins/classic.yaml', 'skins/dark.yaml', 'skins/retro.yaml'] },
    },
  }
}

function defaultRegistry(): CourseRegistry {
  return {
    version: '1.0.0',
    description: 'Course Registry — rated inventory of all uCode docs/ content',
    updated: '2026-07-01T21:20:00Z',
    courses: {
      basic: [
        { file: 'UCODE1_USER_GUIDE.md', title: 'uCode1 BASIC User Guide', completeness: 90, level: 'beginner', relevance: 100, topics: ['BBC BASIC', 'MODE 7', 'teletext', 'graphics', 'CLI'], notes: 'Comprehensive user guide' },
        { file: 'CHARACTER_SET_REFERENCE.md', title: 'Character Set Reference', completeness: 85, level: 'beginner', relevance: 95, topics: ['characters', '128 collection'] },
        { file: 'SPRITE_OBJECT_REFERENCE.md', title: 'Sprite and BOB Object Reference', completeness: 80, level: 'average', relevance: 95, topics: ['sprites', 'BOBs', 'animation'] },
        { file: 'CLI_README.md', title: 'CLI Overview', completeness: 75, level: 'beginner', relevance: 95, topics: ['CLI', 'commands'] },
        { file: 'CLI_COMMANDS.md', title: 'CLI Command Reference', completeness: 80, level: 'beginner', relevance: 95, topics: ['CLI', 'commands', 'reference'] },
        { file: 'QUICK_START.md', title: 'uCode BASIC Quick Start', completeness: 85, level: 'beginner', relevance: 100, topics: ['BBC BASIC', 'quick start'] },
      ],
      gridcore: [
        { file: 'GRID_ALGEBRA_COLUMN_SPECS.md', title: 'Grid Algebra Column Specs', completeness: 95, level: 'advanced', relevance: 100, topics: ['grid algebra', 'columns'] },
        { file: 'HANDOVER_UCODE_GRIDSMITH_BUILDOUT.md', title: 'GridSmith Buildout Handover', completeness: 75, level: 'average', relevance: 90, topics: ['gridsmith', 'buildout'] },
      ],
      spatial: [
        { file: 'UDOS_SPATIAL_ALGEBRA_LOCKED_v1.2.md', title: 'Spatial Algebra Locked Spec v1.2', completeness: 95, level: 'advanced', relevance: 100, topics: ['spatial algebra'] },
        { file: 'UDOS_UCELL_VOXEL_MAPPING_v1.md', title: 'uCell Voxel Mapping v1', completeness: 90, level: 'advanced', relevance: 100, topics: ['ucell', 'voxel'] },
      ],
      tutorials: [
        { file: 'lesson_01.md', title: 'Lesson 1: uCode Basics', completeness: 85, level: 'beginner', relevance: 100, topics: ['BBC BASIC', 'hello world'] },
        { file: 'lesson_02.md', title: 'Lesson 2: Text and Graphics', completeness: 80, level: 'beginner', relevance: 100, topics: ['text', 'graphics'] },
        { file: 'ucode-mini-game.md', title: 'Mini-Game Learning Pathway', completeness: 70, level: 'average', relevance: 100, topics: ['mini-game'] },
      ],
      'top-level': [
        { file: 'UCODE_STUDENT_PATHWAY.md', title: 'Student Pathway v2', completeness: 90, level: 'beginner', relevance: 100, topics: ['student', 'pathway'] },
        { file: 'UCODE_RUNTIME_SPEC.md', title: 'Runtime Specification v2', completeness: 95, level: 'advanced', relevance: 100, topics: ['runtime', 'BBCSDL'] },
        { file: 'GRIDSMITH_DEV_PLAN.md', title: 'GridSmith Dev Plan', completeness: 85, level: 'advanced', relevance: 100, topics: ['gridsmith', 'dev plan'] },
        { file: 'INTEGRATION.md', title: 'Integration Reference', completeness: 80, level: 'average', relevance: 100, topics: ['integration'] },
      ],
    },
  }
}

// ── Page Provider ─────────────────────────────────────────────────

/**
 * Static/demo-only Teletext page provider.
 *
 * This provider never fetches live catalogue data. With no constructor
 * arguments it serves the built-in demo vault config, course registry, and
 * an empty software-library snapshot (`600` reports "No titles catalogued
 * yet" rather than inventing titles). Live published-catalogue data enters
 * only through constructor injection (`vaultConfig`, `courseRegistry`,
 * `library`) supplied by the host — in production the tested uCore
 * catalogue adapter backed by `GET /api/library/search`. GridCore stays
 * fetch-free: there is no socket, filesystem, or network access here.
 *
 * Kept for surface-mode/demo pages and tests. Removing the widget's
 * default instantiation is host-adoption work, deferred outside this card.
 */
export class TeletextPageProvider {
  private vaultConfig: VaultConfig
  private courseRegistry: CourseRegistry
  private library: LibrarySnapshot

  constructor(vaultConfig?: VaultConfig, courseRegistry?: CourseRegistry, library?: LibrarySnapshot) {
    this.vaultConfig = vaultConfig ?? defaultVaultConfig()
    this.courseRegistry = courseRegistry ?? defaultRegistry()
    this.library = library ?? emptyLibrarySnapshot()
  }

  /** Create a PageLoader function that resolves page numbers */
  createPageLoader(): PageLoader {
    return (pageNumber: number): TeletextPage => {
      return this.resolvePage(pageNumber)
    }
  }

  /** Resolve a page number to its content */
  resolvePage(pageNumber: number): TeletextPage {
    // Main index — page 100
    if (pageNumber === 100) return this.buildIndexPage()

    // News headlines — 101
    if (pageNumber === 101) return this.buildNewsPage()

    // Course catalogue — 300
    if (pageNumber === 300) return this.buildCourseIndexPage()
    // Individual courses — 301-310
    if (pageNumber >= 301 && pageNumber <= 310) return this.buildCoursePage(pageNumber - 301)

    // Vault — 400
    if (pageNumber === 400) return this.buildVaultIndexPage()
    // Vault detail — 401-410
    if (pageNumber >= 401 && pageNumber <= 410) return this.buildVaultDetailPage(pageNumber - 401)

    // Documentation — 500
    if (pageNumber === 500) return this.buildDocsIndexPage()
    // Docs by category — 501-510
    if (pageNumber >= 501 && pageNumber <= 510) return this.buildDocCategoryPage(pageNumber - 501)

    // Software Library — 600 (index), 610 (second index when >6 titles)
    if (pageNumber === 600) return this.buildLibraryIndexPage(0)
    if (pageNumber === 610) return this.buildLibraryIndexPage(1)
    // Library titles — 601-609, 611+ (snapshot order across index pages).
    // Bounded by the snapshot size so later pages (888 help, 199 index)
    // are never swallowed by the catch-all.
    const libraryTitleCount = this.library.titles.length
    if (pageNumber >= 601 && pageNumber <= 609) {
      const idx = pageNumber - 601
      if (idx < Math.min(libraryTitleCount, 6)) return this.buildLibraryTitlePage(idx)
    }
    if (pageNumber >= 611) {
      const idx = 6 + (pageNumber - 611)
      if (idx < libraryTitleCount) return this.buildLibraryTitlePage(idx)
    }

    // Help — 888
    if (pageNumber === 888) return this.buildHelpPage()

    // Index — 199
    if (pageNumber === 199) return this.buildSubIndexPage()

    // Unknown page
    return this.buildNotFoundPage(pageNumber)
  }

  // ── Page builders ───────────────────────────────────────────────

  private buildIndexPage(): TeletextPage {
    return {
      page: 100,
      title: 'uCode Main Index',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 100  Main Index',
      content: [
        '    uCODE TELETEXT READER',
        '',
        '  NEWS HEADLINES .......... 101',
        '  COURSE CATALOGUE ........ 300',
        '  VAULT CONFIG ............ 400',
        '  DOCUMENTATION ........... 500',
        '  SOFTWARE LIBRARY ........ 600',
        '',
        '  HELP & ABOUT ............. 888',
        '  INDEX .................... 199',
      ],
      fasttext: [
        { color: 'red', label: 'News', page: 101 },
        { color: 'green', label: 'Courses', page: 300 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildNewsPage(): TeletextPage {
    return {
      page: 101,
      title: 'uCode News',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 101  News Headlines',
      content: [
        '    uCODE NEWS HEADLINES',
        '',
        '  Terminal + Teletext surfaces',
        '  wired to uCode runtime OK>',
        '  prompt. Vault, doc-sites, and',
        '  User Feeds available via',
        '  TELETEXT numeric navigation.',
        '',
        '  GridSmith Agent v0.2.0 with',
        '  6 workflow skills available.',
        '  BBCSDL engine bridge mock',
        '  mode operational.',
      ],
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Courses', page: 300 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildCourseIndexPage(): TeletextPage {
    const categories = Object.keys(this.courseRegistry.courses)
    const lines: string[] = [
      '    COURSE CATALOGUE',
      '',
    ]
    let pageNum = 301
    for (const cat of categories) {
      const lessons = this.courseRegistry.courses[cat] ?? []
      lines.push(`  ${cat.toUpperCase()} (${lessons.length} docs) .... ${pageNum}`)
      pageNum++
    }
    lines.push('')
    lines.push('  Press page number for details')

    return {
      page: 300,
      title: 'Course Catalogue',
      date: this.courseRegistry.updated?.slice(0, 10) ?? '',
      header: 'uCode 300  Course Catalogue',
      content: lines,
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'News', page: 101 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildCoursePage(index: number): TeletextPage {
    const categories = Object.keys(this.courseRegistry.courses)
    if (index >= categories.length) {
      return this.buildNotFoundPage(301 + index)
    }

    const cat = categories[index]
    const lessons = this.courseRegistry.courses[cat] ?? []
    const lines: string[] = [
      `    ${cat.toUpperCase()} DOCUMENTS`,
      '',
    ]
    let count = 0
    for (const l of lessons) {
      if (count >= 18) break
      const prefix = count < 9 ? ` ${count + 1}` : `${count + 1}`
      lines.push(`  ${prefix}. ${l.title.slice(0, 32)}`)
      lines.push(`     [${l.level}] ${l.topics.join(', ').slice(0, 30)}`)
      count++
    }

    return {
      page: 301 + index,
      title: `${cat} Documents`,
      date: '',
      header: `uCode ${301 + index}  ${cat} Docs`,
      content: lines,
      fasttext: [
        { color: 'red', label: 'Courses', page: 300 },
        { color: 'green', label: 'Main', page: 100 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildVaultIndexPage(): TeletextPage {
    const vault = this.vaultConfig.vault
    const lines: string[] = [
      '    VAULT CONFIGURATION',
      '',
      `  Path: ${vault.path}`,
      '',
    ]

    // Variable sections
    lines.push('  VARIABLES:')
    for (const [key, section] of Object.entries(vault.variables)) {
      lines.push(`    ${key}: ${section.description.slice(0, 30)}`)
    }

    lines.push('')
    lines.push(`  SECRETS: ${vault.secrets.keys.length} keys stored in ${vault.secrets.store}`)

    lines.push('')
    lines.push('  Press 401 for secret details')

    return {
      page: 400,
      title: 'Vault Configuration',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 400  Vault Config',
      content: lines,
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Secrets', page: 401 },
        { color: 'yellow', label: 'Courses', page: 300 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildVaultDetailPage(index: number): TeletextPage {
    if (index === 0) {
      // Secrets detail
      const vault = this.vaultConfig.vault
      const lines: string[] = [
        '    VAULT SECRETS',
        '',
        `  Store: ${vault.secrets.store}`,
        '',
      ]
      for (const key of vault.secrets.keys) {
        lines.push(`  ${key}: [SET]`)
      }
      lines.push('')
      lines.push('  Values never displayed here.')

      return {
        page: 401,
        title: 'Vault Secrets',
        date: '',
        header: 'uCode 401  Vault Secrets',
        content: lines,
        fasttext: [
          { color: 'red', label: 'Back', page: 400 },
          { color: 'green', label: 'Main', page: 100 },
          { color: 'yellow', label: 'Courses', page: 300 },
          { color: 'cyan', label: 'Docs', page: 500 },
        ],
      }
    }

    return this.buildNotFoundPage(401 + index)
  }

  private buildDocsIndexPage(): TeletextPage {
    const lines: string[] = [
      '    DOCUMENTATION INDEX',
      '',
      '  BASIC Runtime Docs ..... 501',
      '  GridCore Docs ........... 502',
      '  Spatial Algebra Docs .... 503',
      '  Tutorials ............... 504',
      '  Top-Level Docs ........... 505',
      '',
      '  Press page number for listing',
    ]

    return {
      page: 500,
      title: 'Documentation Index',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 500  Documentation',
      content: lines,
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Courses', page: 300 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }

  private buildDocCategoryPage(index: number): TeletextPage {
    const categories = Object.keys(this.courseRegistry.courses)
    if (index >= categories.length) return this.buildNotFoundPage(501 + index)

    const cat = categories[index]
    const lessons = this.courseRegistry.courses[cat] ?? []
    const lines: string[] = [
      `    ${cat.toUpperCase()} DOCS (${lessons.length} files)`,
      '',
    ]
    for (let i = 0; i < Math.min(lessons.length, 18); i++) {
      lines.push(`  * ${lessons[i].title.slice(0, 35)}`)
    }

    return {
      page: 501 + index,
      title: `${cat} Docs`,
      date: '',
      header: `uCode ${501 + index}  ${cat} Docs`,
      content: lines,
      fasttext: [
        { color: 'red', label: 'Docs', page: 500 },
        { color: 'green', label: 'Main', page: 100 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }

  // ── Software Library pages ──────────────────────────────────────

  private buildLibraryIndexPage(indexPage = 0): TeletextPage {
    const titles = this.library.titles
    const lines: string[] = [
      indexPage === 0 ? '    SOFTWARE LIBRARY' : '    SOFTWARE LIBRARY (2)',
      '',
    ]

    if (this.library.depot) {
      lines.push(`  Depot: ${this.library.depot.root}`)
      lines.push(
        `  Retained ${formatBytes(this.library.depot.retainedBytes)} / reclaim ${formatBytes(this.library.depot.reclaimableBytes)}`,
      )
      lines.push('')
    }

    const pageOf = (index: number): number => (index < 6 ? 601 + index : 611 + (index - 6))
    const PER_PAGE = 6
    if (titles.length === 0) {
      lines.push('  No titles catalogued yet.')
      lines.push('')
      lines.push('  Register capsules in the terminal')
      lines.push('  with SONIC, then reload this page.')
    } else {
      const pageTitles = titles.slice(indexPage * PER_PAGE, (indexPage + 1) * PER_PAGE)
      lines.push(`  TITLES (${titles.length})`)
      pageTitles.forEach((title, i) => {
        const status = title.editions[0]?.status ?? 'research'
        const label = `${title.title} [${status}]`
        const dots = '.'.repeat(Math.max(3, 34 - label.length))
        lines.push(`  ${label} ${dots} ${pageOf(indexPage * PER_PAGE + i)}`)
      })

      if (titles.length > PER_PAGE) {
        lines.push('')
        lines.push(
          indexPage === 0
            ? '  More titles ............... 610'
            : '  First index ............... 600',
        )
      }

      const counts = countByStatus(titles)
      const order: LibraryStatus[] = ['research', 'configured', 'verified', 'enhanced', 'release']
      const summary = order
        .filter((status) => (counts[status] ?? 0) > 0)
        .map((status) => `${status} ${counts[status] ?? 0}`)
        .join('  ')
      if (summary) {
        lines.push('')
        lines.push(`  ${summary}`)
      }
      lines.push('')
      lines.push('  Filter: status shown per title;')
      lines.push('  launchable titles first in snapshot.')
    }

    const indexPageNumber = indexPage === 0 ? 600 : 610
    return {
      page: indexPageNumber,
      title: 'Software Library',
      date: this.library.generatedAt?.slice(0, 10) ?? '',
      header: `uCode ${indexPageNumber}  Software Library${indexPage === 0 ? '' : ' (2)'}`,
      content: lines.map((item) => item.slice(0, 40)),
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Library', page: 600 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }

  private buildLibraryTitlePage(index: number): TeletextPage {
    const pageOf = (i: number): number => (i < 6 ? 601 + i : 611 + (i - 6))
    const title = this.library.titles[index]
    if (!title) return this.buildNotFoundPage(pageOf(index))

    const lines: string[] = [
      `  ${title.title.toUpperCase()}`,
      '',
      `  provenance: ${title.provenance}`,
      `  ${title.summary}`,
      '',
      `  EDITIONS (${title.editions.length})`,
    ]

    for (const edition of title.editions.slice(0, 3)) {
      lines.push(`  ${edition.id}`)
      lines.push(`    ${edition.treatment} / ${edition.status} / ${edition.mediaPolicy}`)
      for (const capsule of edition.capsules.slice(0, 2)) {
        const state = capsule.verified ? 'ok' : 'unverified'
        lines.push(`    ${capsule.id} ${capsule.version} ${formatBytes(capsule.bytes)} ${state}`)
        if (capsule.sha256) lines.push(`    sha ${capsule.sha256.slice(0, 16)}`)
      }
    }

    lines.push('')
    lines.push('  Press 600 for the library')

    return {
      page: pageOf(index),
      title: title.title,
      date: this.library.generatedAt?.slice(0, 10) ?? '',
      header: `uCode ${pageOf(index)}  ${title.title.slice(0, 20)}`,
      content: lines.map((item) => item.slice(0, 40)),
      fasttext: [
        { color: 'red', label: 'Library', page: 600 },
        { color: 'green', label: 'Main', page: 100 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }

  private buildHelpPage(): TeletextPage {
    return {
      page: 888,
      title: 'Help & About',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 888  Help',
      content: [
        '    HELP & ABOUT uCode',
        '',
        '  uCode v2.0 — Retro Computing',
        '  Education Platform',
        '',
        '  Type OK> HELP for commands',
        '  Type OK> TELETEXT for this reader',
        '',
        '  Number keys 0-9 navigate pages',
        '  ESC returns to Terminal',
        '',
        '  Main Index .............. 100',
        '  Course Catalogue ........ 300',
        '  Vault Config ............ 400',
        '  Documentation ........... 500',
        '  Software Library ........ 600',
      ],
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Courses', page: 300 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Docs', page: 500 },
      ],
    }
  }

  private buildSubIndexPage(): TeletextPage {
    return {
      page: 199,
      title: 'Full Index',
      date: new Date().toISOString().slice(0, 10),
      header: 'uCode 199  Full Index',
      content: [
        '    FULL PAGE INDEX',
        '',
        '  100 — Main Index',
        '  101 — News Headlines',
        '  199 — Full Index (this page)',
        '  300 — Course Catalogue',
        '  301+ — Individual Courses',
        '  400 — Vault Configuration',
        '  401 — Vault Secrets',
        '  500 — Documentation Index',
        '  501+ — Doc Categories',
        '  600 — Software Library',
        '  601+ — Library Titles',
        '  888 — Help & About',
      ],
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Courses', page: 300 },
        { color: 'yellow', label: 'Vault', page: 400 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }

  private buildNotFoundPage(pageNumber: number): TeletextPage {
    return {
      page: pageNumber,
      title: 'Page Not Found',
      date: '',
      header: `uCode ${pageNumber}  Not Found`,
      content: [
        `    PAGE ${pageNumber} NOT FOUND`,
        '',
        '  This page is not available.',
        '',
        '  Press 100 for Main Index',
        '  Press 199 for Full Index',
      ],
      fasttext: [
        { color: 'red', label: 'Main', page: 100 },
        { color: 'green', label: 'Index', page: 199 },
        { color: 'yellow', label: 'Courses', page: 300 },
        { color: 'cyan', label: 'Help', page: 888 },
      ],
    }
  }
}
