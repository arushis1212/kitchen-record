import type { City } from '../types';
import { austin } from './austin';
import { chicago } from './chicago';
import { king } from './king';
import { nyc } from './nyc';
import { sf } from './sf';

export const CITIES: readonly City[] = [nyc, chicago, king, sf, austin];

export const cityById = (id: string | null | undefined): City | null => CITIES.find((city) => city.id === id) ?? null;
