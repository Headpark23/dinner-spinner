import type { OccasionPack } from '../../types/occasion';
import { CHRISTMAS_DINNER_PACK } from './christmas';
import { HOUSE_PARTY_PACK } from './houseParty';
import { SUNDAY_ROAST_PACK } from './sundayRoast';
import { NEW_YEARS_EVE_PACK } from './newYearsEve';
import { SUMMER_BBQ_PACK } from './summerBbq';
import { EASTER_FEAST_PACK } from './easterFeast';
import { DATE_NIGHT_PACK } from './dateNight';
import { KIDS_BIRTHDAY_PACK } from './kidsBirthday';
import { MATCH_NIGHT_PACK } from './matchNight';

export const OCCASION_LIST: OccasionPack[] = [
  CHRISTMAS_DINNER_PACK,
  HOUSE_PARTY_PACK,
  SUNDAY_ROAST_PACK,
  NEW_YEARS_EVE_PACK,
  SUMMER_BBQ_PACK,
  EASTER_FEAST_PACK,
  DATE_NIGHT_PACK,
  KIDS_BIRTHDAY_PACK,
  MATCH_NIGHT_PACK,
];

export const OCCASION_PACKS: Record<string, OccasionPack> = Object.fromEntries(
  OCCASION_LIST.map((pack) => [pack.id, pack])
);

export function getOccasionPack(id: string): OccasionPack {
  return OCCASION_PACKS[id] ?? CHRISTMAS_DINNER_PACK;
}

export {
  CHRISTMAS_DINNER_PACK,
  HOUSE_PARTY_PACK,
  SUNDAY_ROAST_PACK,
  NEW_YEARS_EVE_PACK,
  SUMMER_BBQ_PACK,
  EASTER_FEAST_PACK,
  DATE_NIGHT_PACK,
  KIDS_BIRTHDAY_PACK,
  MATCH_NIGHT_PACK,
};
