import type { FigureKindId } from '../../generator/themes/figures';
import type { DrawFn } from '../types';
import { drawCat, drawCow, drawDog, drawHorse, drawPig, drawSheep } from './animals';
import { drawChicken, drawDuck, drawFlyingBird, drawGull, drawPigeon, drawSongbird } from './birds';
import { drawAdult, drawChild } from './people';

/** Drawings for the shared people and animals (FIGURE_KINDS), keyed by kind id. */
export const FIGURE_ART: Record<FigureKindId, DrawFn> = {
  person: drawAdult,
  child: drawChild,
  dog: drawDog,
  cat: drawCat,
  pigeon: drawPigeon,
  songbird: drawSongbird,
  gull: drawGull,
  'bird-flying': drawFlyingBird,
  duck: drawDuck,
  horse: drawHorse,
  cow: drawCow,
  sheep: drawSheep,
  pig: drawPig,
  chicken: drawChicken,
};
