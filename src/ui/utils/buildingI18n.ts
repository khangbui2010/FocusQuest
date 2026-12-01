import {
  BuildingDefinition,
  CivilizationEra,
} from '../../core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../core/civilization/buildingCatalog.ts';
import { translate } from '../../i18n/translator.ts';
import { SupportedLocale, TranslationKey } from '../../i18n/types.ts';

const BUILDING_NAME_KEYS: Record<string, TranslationKey> = {
  stone_age_campfire: 'buildings.stone_age_campfire.name',
  stone_age_totem: 'buildings.stone_age_totem.name',
  stone_age_study_cave: 'buildings.stone_age_study_cave.name',
  stone_age_elder_hut: 'buildings.stone_age_elder_hut.name',
  stone_age_foraging_post: 'buildings.stone_age_foraging_post.name',
  stone_age_food_cache: 'buildings.stone_age_food_cache.name',
  bronze_apiary: 'buildings.bronze_apiary.name',
  bronze_watchtower: 'buildings.bronze_watchtower.name',
  bronze_longhouse: 'buildings.bronze_longhouse.name',
  bronze_scribe_hall: 'buildings.bronze_scribe_hall.name',
  bronze_town_hall: 'buildings.bronze_town_hall.name',
  bronze_market_stall: 'buildings.bronze_market_stall.name',
  bronze_irrigated_field: 'buildings.bronze_irrigated_field.name',
  bronze_grain_silo: 'buildings.bronze_grain_silo.name',
  bronze_craft_workshop: 'buildings.bronze_craft_workshop.name',
  bronze_forge: 'buildings.bronze_forge.name',
  iron_aqueduct: 'buildings.iron_aqueduct.name',
  iron_milestone_arch: 'buildings.iron_milestone_arch.name',
  iron_hall: 'buildings.iron_hall.name',
  iron_chronicle_archive: 'buildings.iron_chronicle_archive.name',
  iron_senate: 'buildings.iron_senate.name',
  iron_watermill: 'buildings.iron_watermill.name',
  iron_quarry: 'buildings.iron_quarry.name',
  iron_canal_wharf: 'buildings.iron_canal_wharf.name',
  iron_foundry: 'buildings.iron_foundry.name',
  iron_guildhouse: 'buildings.iron_guildhouse.name',
};

const BUILDING_DESC_KEYS: Record<string, TranslationKey> = {
  stone_age_campfire: 'buildings.stone_age_campfire.description',
  stone_age_totem: 'buildings.stone_age_totem.description',
  stone_age_study_cave: 'buildings.stone_age_study_cave.description',
  stone_age_elder_hut: 'buildings.stone_age_elder_hut.description',
  stone_age_foraging_post: 'buildings.stone_age_foraging_post.description',
  stone_age_food_cache: 'buildings.stone_age_food_cache.description',
  bronze_apiary: 'buildings.bronze_apiary.description',
  bronze_watchtower: 'buildings.bronze_watchtower.description',
  bronze_longhouse: 'buildings.bronze_longhouse.description',
  bronze_scribe_hall: 'buildings.bronze_scribe_hall.description',
  bronze_town_hall: 'buildings.bronze_town_hall.description',
  bronze_market_stall: 'buildings.bronze_market_stall.description',
  bronze_irrigated_field: 'buildings.bronze_irrigated_field.description',
  bronze_grain_silo: 'buildings.bronze_grain_silo.description',
  bronze_craft_workshop: 'buildings.bronze_craft_workshop.description',
  bronze_forge: 'buildings.bronze_forge.description',
  iron_aqueduct: 'buildings.iron_aqueduct.description',
  iron_milestone_arch: 'buildings.iron_milestone_arch.description',
  iron_hall: 'buildings.iron_hall.description',
  iron_chronicle_archive: 'buildings.iron_chronicle_archive.description',
  iron_senate: 'buildings.iron_senate.description',
  iron_watermill: 'buildings.iron_watermill.description',
  iron_quarry: 'buildings.iron_quarry.description',
  iron_canal_wharf: 'buildings.iron_canal_wharf.description',
  iron_foundry: 'buildings.iron_foundry.description',
  iron_guildhouse: 'buildings.iron_guildhouse.description',
};

const VILLAGER_ROLE_KEYS: Record<string, TranslationKey> = {
  elder: 'civ.villager.role.elder',
  crafter: 'civ.villager.role.crafter',
  woodworker: 'civ.villager.role.woodworker',
  smith: 'civ.villager.role.smith',
  merchant: 'civ.villager.role.merchant',
  mason: 'civ.villager.role.mason',
  metallurgist: 'civ.villager.role.metallurgist',
  broker: 'civ.villager.role.broker',
  architect: 'civ.villager.role.architect',
};

const ERA_KEYS: Record<CivilizationEra, TranslationKey> = {
  STONE_AGE: 'eras.STONE_AGE',
  BRONZE_AGE: 'eras.BRONZE_AGE',
  IRON_AGE: 'eras.IRON_AGE',
  MEDIEVAL: 'eras.MEDIEVAL',
  EARLY_MODERN: 'eras.EARLY_MODERN',
  MODERN: 'eras.MODERN',
  FUTURISTIC: 'eras.FUTURISTIC',
  INTERPLANETARY: 'eras.INTERPLANETARY',
};

export function getLocalizedBuildingName(
  locale: SupportedLocale,
  defOrId: BuildingDefinition | string | null | undefined,
  fallbackName?: string
): string {
  const id = typeof defOrId === 'string' ? defOrId : defOrId?.id;
  if (id && BUILDING_NAME_KEYS[id]) {
    return translate(locale, BUILDING_NAME_KEYS[id]);
  }
  if (fallbackName) return fallbackName;
  if (typeof defOrId === 'object' && defOrId?.name) return defOrId.name;
  if (id) {
    const def = getBuildingDefinition(id);
    if (def?.name) return def.name;
  }
  return id ?? '';
}

export function getLocalizedBuildingDescription(
  locale: SupportedLocale,
  defOrId: BuildingDefinition | string | null | undefined,
  fallbackDescription?: string
): string {
  const id = typeof defOrId === 'string' ? defOrId : defOrId?.id;
  if (id && BUILDING_DESC_KEYS[id]) {
    return translate(locale, BUILDING_DESC_KEYS[id]);
  }
  if (fallbackDescription) return fallbackDescription;
  if (typeof defOrId === 'object' && defOrId?.description) return defOrId.description;
  if (id) {
    const def = getBuildingDefinition(id);
    if (def?.description) return def.description;
  }
  return '';
}

export function getLocalizedVillagerRoleName(
  locale: SupportedLocale,
  role: string | null | undefined
): string {
  if (!role) return '';
  if (role in VILLAGER_ROLE_KEYS) {
    return translate(locale, VILLAGER_ROLE_KEYS[role]);
  }
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function getLocalizedEraName(
  locale: SupportedLocale,
  era: CivilizationEra | string | null | undefined
): string {
  if (!era) {
    return translate(locale, 'eras.STONE_AGE');
  }
  if (era in ERA_KEYS) {
    return translate(locale, ERA_KEYS[era as CivilizationEra]);
  }
  return String(era)
    .toLowerCase()
    .split('_')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}
