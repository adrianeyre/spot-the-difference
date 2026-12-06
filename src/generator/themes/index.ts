import type { ThemeId } from '../types';
import type { ThemeDef } from './types';
import { beach } from './beach';
import { city } from './city';
import { farm } from './farm';
import { park } from './park';
import { underwater } from './underwater';

export const THEMES: Record<ThemeId, ThemeDef> = { park, city, beach, farm, underwater };
