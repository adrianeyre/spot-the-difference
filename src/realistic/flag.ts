/**
 * Realistic levels are built behind a build-time flag (PRD 0003 RO1): with VITE_REALISTIC_LEVELS
 * unset, nothing changes for players and the SVG levels are used. With it set to 1, any level the
 * render store holds is played from its renders; levels it doesn't hold yet still use SVG.
 *
 * Kept apart from rendered.ts so the save store can read it without loading the render code.
 */
export const REALISTIC_LEVELS = import.meta.env.VITE_REALISTIC_LEVELS === '1';
