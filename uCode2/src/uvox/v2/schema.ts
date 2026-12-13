/**
 * uvox/2 JSON Schema — for validation and tooling.
 *
 * Generated from TypeScript types in types.ts.
 * This schema is the authoritative contract for uvox/2 documents.
 */

import type { JSONSchema7 } from 'json-schema'

export const UVOX_V2_JSON_SCHEMA: JSONSchema7 = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'https://ucode.dev/schemas/uvox-2.schema.json',
  title: 'uvox/2 — Universal Voxel Exchange Format v2',
  type: 'object',
  required: [
    'format',
    'exportId',
    'createdAt',
    'sourceVersion',
    'geography',
    'provenance',
    'layerMaps',
    'sprites',
    'bobs',
    'bobPlacements',
    'teletextPages',
    'interactionRegions',
    'behaviorRefs',
  ],
  properties: {
    format: { type: 'string', const: 'uvox/2' },
    exportId: { type: 'string', format: 'uuid' },
    createdAt: { type: 'string', format: 'date-time' },
    sourceVersion: { type: 'string' },
    geography: { $ref: '#/definitions/geography' },
    provenance: { $ref: '#/definitions/provenance' },
    layerMaps: { type: 'array', items: { $ref: '#/definitions/layerMap' } },
    sprites: { type: 'array', items: { $ref: '#/definitions/sprite' } },
    bobs: { type: 'array', items: { $ref: '#/definitions/bob' } },
    bobPlacements: { type: 'array', items: { $ref: '#/definitions/bobPlacement' } },
    teletextPages: { type: 'array', items: { $ref: '#/definitions/teletextPage' } },
    interactionRegions: { type: 'array', items: { $ref: '#/definitions/interactionRegion' } },
    behaviorRefs: { type: 'array', items: { $ref: '#/definitions/behaviorRef' } },
  },
  definitions: {
    geography: {
      type: 'object',
      required: ['projection', 'bounds', 'layerGrid', 'worldLevelStep', 'firstSurfaceLevel'],
      properties: {
        projection: { type: 'string' },
        bounds: {
          type: 'object',
          required: ['latMin', 'latMax', 'lonMin', 'lonMax'],
          properties: {
            latMin: { type: 'number', minimum: -90, maximum: 90 },
            latMax: { type: 'number', minimum: -90, maximum: 90 },
            lonMin: { type: 'number', minimum: -180, maximum: 180 },
            lonMax: { type: 'number', minimum: -180, maximum: 180 },
          },
        },
        layerGrid: {
          type: 'object',
          required: ['cols', 'rows'],
          properties: {
            cols: { type: 'integer', const: 80 },
            rows: { type: 'integer', const: 96 },
          },
        },
        worldLevelStep: { type: 'integer', const: 100 },
        firstSurfaceLevel: { type: 'integer', const: 200 },
      },
    },
    provenance: {
      type: 'object',
      required: ['exportedBy'],
      properties: {
        exportedBy: { type: 'string' },
        ucode1Commit: { type: 'string' },
        gridcoreVersion: { type: 'string' },
        sourceChecksums: { type: 'object', additionalProperties: { type: 'string' } },
      },
    },
    layerMap: {
      type: 'object',
      required: ['id', 'name', 'colour', 'visible', 'opacity', 'blendMode', 'cells'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        colour: { type: 'integer', minimum: 0, maximum: 7 },
        visible: { type: 'boolean' },
        opacity: { type: 'number', minimum: 0, maximum: 1 },
        blendMode: { type: 'string' },
        cells: { type: 'array', items: { $ref: '#/definitions/layerMapCell' } },
      },
    },
    layerMapCell: {
      type: 'object',
      required: ['col', 'row', 'pattern'],
      properties: {
        col: { type: 'integer', minimum: 0, maximum: 79 },
        row: { type: 'integer', minimum: 0, maximum: 95 },
        pattern: { type: 'integer', minimum: 0, maximum: 63 },
        char: { type: 'string', maxLength: 1 },
        fg: { type: 'integer', minimum: 0, maximum: 7 },
        bg: { type: 'integer', minimum: 0, maximum: 7 },
        z: { type: 'number', minimum: -11000, maximum: 9000 },
        behaviorRef: { type: 'string' },
      },
    },

    sprite: {
      type: 'object',
      required: ['id', 'name', 'width', 'height', 'frames'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        width: { type: 'integer', minimum: 1 },
        height: { type: 'integer', minimum: 1 },
        frames: { type: 'array', items: { $ref: '#/definitions/spriteFrame' } },
        fps: { type: 'number', minimum: 0 },
      },
    },
    spriteFrame: {
      type: 'object',
      required: ['cells'],
      properties: { cells: { type: 'array', items: { $ref: '#/definitions/spriteCell' } } },
    },
    spriteCell: {
      type: 'object',
      required: ['col', 'row', 'char', 'fg', 'bg'],
      properties: {
        col: { type: 'integer', minimum: 0 },
        row: { type: 'integer', minimum: 0 },
        char: { type: 'string', maxLength: 1 },
        fg: { type: 'integer', minimum: 0, maximum: 7 },
        bg: { type: 'integer', minimum: 0, maximum: 7 },
      },
    },
    bob: {
      type: 'object',
      required: ['id', 'widthDots', 'heightDots', 'frames'],
      properties: {
        id: { type: ['string', 'number'] },
        name: { type: 'string' },
        widthDots: { type: 'integer', minimum: 1, maximum: 32 },
        heightDots: { type: 'integer', minimum: 1, maximum: 32 },
        frames: { type: 'array', items: { $ref: '#/definitions/bobFrame' } },
        transparentIndex: { type: 'integer', minimum: 0, maximum: 255 },
        bankId: {
          description: 'Additive Sprint 6a field (specVersion stays 1): versioned sprite bank this BOB belongs to.',
          type: ['string', 'number'],
        },
        assetRef: { type: 'string' },
        hotspot: {
          type: 'object',
          required: ['x', 'y'],
          properties: { x: { type: 'integer' }, y: { type: 'integer' } },
        },
      },
    },
    bobFrame: {
      type: 'object',
      required: ['widthDots', 'heightDots', 'dots'],
      properties: {
        widthDots: { type: 'integer', minimum: 1, maximum: 32 },
        heightDots: { type: 'integer', minimum: 1, maximum: 32 },
        dots: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 255 } },
        durationMs: { type: 'integer', minimum: 1 },
      },
    },
    bobPlacement: {
      description: 'Live BOB placement (Sprint 6a: optional zIndex, absent = 0).',
      type: 'object',
      required: ['bobId', 'xDots', 'yDots', 'frame', 'visible'],
      properties: {
        bobId: { type: ['string', 'number'] },
        xDots: { type: 'number' },
        yDots: { type: 'number' },
        vxDotsPerStep: { type: 'number' },
        vyDotsPerStep: { type: 'number' },
        frame: { type: 'integer', minimum: 0 },
        visible: { type: 'boolean' },
        zIndex: {
          description: 'Additive Sprint 6a field: blit order, lower paints first. Absent = 0.',
          type: 'integer',
        },
        collisionBox: {
          type: 'object',
          required: ['x', 'y', 'width', 'height'],
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            width: { type: 'number' },
            height: { type: 'number' },
          },
        },
      },
    },

    teletextPage: {
      type: 'object',
      required: ['page', 'title', 'header', 'content', 'fasttext'],
      properties: {
        page: { type: 'integer', minimum: 0, maximum: 999 },
        title: { type: 'string' },
        date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        header: { type: 'string' },
        content: { type: 'array', items: { type: 'string' }, maxItems: 25 },
        fasttext: { type: 'array', items: { $ref: '#/definitions/fastTextLink' }, maxItems: 4 },
        subpage: { type: 'integer', minimum: 0 },
        flags: { type: 'object', additionalProperties: { type: 'boolean' } },
      },
    },
    fastTextLink: {
      type: 'object',
      required: ['color', 'label', 'page'],
      properties: {
        color: { type: 'string', enum: ['red', 'green', 'yellow', 'cyan'] },
        label: { type: 'string' },
        page: { type: 'integer', minimum: 0, maximum: 999 },
      },
    },
    interactionRegion: {
      type: 'object',
      required: ['id', 'bounds', 'action', 'label', 'role'],
      properties: {
        id: { type: 'string' },
        bounds: { $ref: '#/definitions/latticeRect' },
        action: { $ref: '#/definitions/gridAction' },
        label: { type: 'string' },
        role: { type: 'string', enum: ['button', 'link', 'cell', 'tool', 'document', 'graphics'] },
        disabled: { type: 'boolean' },
        selected: { type: 'boolean' },
        focusOrder: { type: 'integer', minimum: 0 },
        zIndex: { type: 'integer' },
      },
    },
    latticeRect: {
      type: 'object',
      required: ['x', 'y', 'width', 'height'],
      properties: {
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number', minimum: 0 },
        height: { type: 'number', minimum: 0 },
      },
    },
    gridAction: {
      type: 'object',
      required: ['type'],
      properties: { type: { type: 'string' } },
      additionalProperties: true,
    },
    behaviorRef: {
      type: 'object',
      required: ['ref', 'type'],
      properties: {
        ref: { type: 'string' },
        type: { type: 'string' },
        description: { type: 'string' },
        params: { type: 'object', additionalProperties: true },
        appliesTo: {
          type: 'array',
          items: {
            type: 'object',
            required: ['layerMapId', 'col', 'row'],
            properties: {
              layerMapId: { type: 'string' },
              col: { type: 'integer', minimum: 0, maximum: 79 },
              row: { type: 'integer', minimum: 0, maximum: 95 },
            },
          },
        },
      },
    },
  },
}

/** Validate a value against the uvox/2 schema. */
export function validateUvoxV2(value: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  if (!value || typeof value !== 'object') {
    errors.push('Root must be an object')
    return { valid: false, errors }
  }

  const v = value as Record<string, unknown>

  if (v.format !== 'uvox/2') {
    errors.push(`format must be "uvox/2", got "${v.format}"`)
  }

  if (typeof v.exportId !== 'string') {
    errors.push('exportId must be a string')
  }

  if (typeof v.createdAt !== 'string') {
    errors.push('createdAt must be a string')
  }

  if (typeof v.sourceVersion !== 'string') {
    errors.push('sourceVersion must be a string')
  }

  if (!v.geography || typeof v.geography !== 'object') {
    errors.push('geography must be an object')
  }

  if (!v.provenance || typeof v.provenance !== 'object') {
    errors.push('provenance must be an object')
  }

  if (!Array.isArray(v.layerMaps)) {
    errors.push('layerMaps must be an array')
  }

  if (!Array.isArray(v.sprites)) {
    errors.push('sprites must be an array')
  }

  if (!Array.isArray(v.bobs)) {
    errors.push('bobs must be an array')
  }

  if (!Array.isArray(v.bobPlacements)) {
    errors.push('bobPlacements must be an array')
  }

  if (!Array.isArray(v.teletextPages)) {
    errors.push('teletextPages must be an array')
  }

  if (!Array.isArray(v.interactionRegions)) {
    errors.push('interactionRegions must be an array')
  }

  if (!Array.isArray(v.behaviorRefs)) {
    errors.push('behaviorRefs must be an array')
  }

  return { valid: errors.length === 0, errors }
}