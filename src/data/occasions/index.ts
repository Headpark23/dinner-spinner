import type { OccasionPack } from '../../types/occasion';
import { CHRISTMAS_DINNER_PACK } from './christmas';

export const OCCASION_PACKS: Record<string, OccasionPack> = {
  christmas: CHRISTMAS_DINNER_PACK,
};

export function getOccasionPack(id: string): OccasionPack {
  return OCCASION_PACKS[id] ?? CHRISTMAS_DINNER_PACK;
}

export { CHRISTMAS_DINNER_PACK };
