/**
 * Level scale steps, shared by the address, the UID and the stack.
 *
 * This lives on its own so the UID never has to import the stack it is used by — `uid` needs the
 * step, `world-stack` needs `uid`, and importing the constant the other way round is an import
 * cycle the module-layering test correctly refuses.
 */
export const WORLD_LEVEL_STEP = 100

/** The first level with a planet-surface extent; L100 is the system band. */
export const FIRST_SURFACE_LEVEL = 200
