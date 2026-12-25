import {
  BuildingDefinition,
  CivilizationEra,
} from '../../core/civilization/buildingTypes.ts';
import { getBuildingDefinition } from '../../core/civilization/buildingCatalog.ts';
import { translate } from '../../i18n/translator.ts';
import { SupportedLocale, TranslationKey } from '../../i18n/types.ts';

const BUILDING_NAME_KEYS: Record<string, TranslationKey> = {
  line_provisions: 'buildings.line_provisions.name',
  line_dwelling: 'buildings.line_dwelling.name',
  line_wisdom: 'buildings.line_wisdom.name',
  line_hearth: 'buildings.line_hearth.name',
  line_monument: 'buildings.line_monument.name',
  line_survey: 'buildings.line_survey.name',
  line_workshop: 'buildings.line_workshop.name',
  line_council: 'buildings.line_council.name',
  line_aqueduct: 'buildings.line_aqueduct.name',
  line_guildhouse: 'buildings.line_guildhouse.name',
  line_amphitheater: 'buildings.line_amphitheater.name',
  line_academy: 'buildings.line_academy.name',
  line_windmill: 'buildings.line_windmill.name',
  line_keep: 'buildings.line_keep.name',
  line_printing_press: 'buildings.line_printing_press.name',
  line_observatory: 'buildings.line_observatory.name',
  line_rail_depot: 'buildings.line_rail_depot.name',
  line_conservatory: 'buildings.line_conservatory.name',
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
  line_provisions: 'buildings.line_provisions.description',
  line_dwelling: 'buildings.line_dwelling.description',
  line_wisdom: 'buildings.line_wisdom.description',
  line_hearth: 'buildings.line_hearth.description',
  line_monument: 'buildings.line_monument.description',
  line_survey: 'buildings.line_survey.description',
  line_workshop: 'buildings.line_workshop.description',
  line_council: 'buildings.line_council.description',
  line_aqueduct: 'buildings.line_aqueduct.description',
  line_guildhouse: 'buildings.line_guildhouse.description',
  line_amphitheater: 'buildings.line_amphitheater.description',
  line_academy: 'buildings.line_academy.description',
  line_windmill: 'buildings.line_windmill.description',
  line_keep: 'buildings.line_keep.description',
  line_printing_press: 'buildings.line_printing_press.description',
  line_observatory: 'buildings.line_observatory.description',
  line_rail_depot: 'buildings.line_rail_depot.description',
  line_conservatory: 'buildings.line_conservatory.description',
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

const BAND_TEXT_KEY_MAP: Record<string, TranslationKey> = {
  'buildings.line_provisions.bands.stone.name': 'buildings.line_provisions.bands.stone.name',
  'buildings.line_provisions.bands.stone.desc': 'buildings.line_provisions.bands.stone.desc',
  'buildings.line_provisions.bands.bronze.name': 'buildings.line_provisions.bands.bronze.name',
  'buildings.line_provisions.bands.bronze.desc': 'buildings.line_provisions.bands.bronze.desc',
  'buildings.line_provisions.bands.iron.name': 'buildings.line_provisions.bands.iron.name',
  'buildings.line_provisions.bands.iron.desc': 'buildings.line_provisions.bands.iron.desc',
  'buildings.line_provisions.bands.classical.name': 'buildings.line_provisions.bands.classical.name',
  'buildings.line_provisions.bands.classical.desc': 'buildings.line_provisions.bands.classical.desc',
  'buildings.line_dwelling.bands.stone.name': 'buildings.line_dwelling.bands.stone.name',
  'buildings.line_dwelling.bands.stone.desc': 'buildings.line_dwelling.bands.stone.desc',
  'buildings.line_dwelling.bands.bronze.name': 'buildings.line_dwelling.bands.bronze.name',
  'buildings.line_dwelling.bands.bronze.desc': 'buildings.line_dwelling.bands.bronze.desc',
  'buildings.line_dwelling.bands.iron.name': 'buildings.line_dwelling.bands.iron.name',
  'buildings.line_dwelling.bands.iron.desc': 'buildings.line_dwelling.bands.iron.desc',
  'buildings.line_dwelling.bands.classical.name': 'buildings.line_dwelling.bands.classical.name',
  'buildings.line_dwelling.bands.classical.desc': 'buildings.line_dwelling.bands.classical.desc',
  'buildings.line_wisdom.bands.stone.name': 'buildings.line_wisdom.bands.stone.name',
  'buildings.line_wisdom.bands.stone.desc': 'buildings.line_wisdom.bands.stone.desc',
  'buildings.line_wisdom.bands.bronze.name': 'buildings.line_wisdom.bands.bronze.name',
  'buildings.line_wisdom.bands.bronze.desc': 'buildings.line_wisdom.bands.bronze.desc',
  'buildings.line_wisdom.bands.iron.name': 'buildings.line_wisdom.bands.iron.name',
  'buildings.line_wisdom.bands.iron.desc': 'buildings.line_wisdom.bands.iron.desc',
  'buildings.line_wisdom.bands.classical.name': 'buildings.line_wisdom.bands.classical.name',
  'buildings.line_wisdom.bands.classical.desc': 'buildings.line_wisdom.bands.classical.desc',
  'buildings.line_hearth.bands.stone.name': 'buildings.line_hearth.bands.stone.name',
  'buildings.line_hearth.bands.stone.desc': 'buildings.line_hearth.bands.stone.desc',
  'buildings.line_hearth.bands.bronze.name': 'buildings.line_hearth.bands.bronze.name',
  'buildings.line_hearth.bands.bronze.desc': 'buildings.line_hearth.bands.bronze.desc',
  'buildings.line_hearth.bands.iron.name': 'buildings.line_hearth.bands.iron.name',
  'buildings.line_hearth.bands.iron.desc': 'buildings.line_hearth.bands.iron.desc',
  'buildings.line_hearth.bands.classical.name': 'buildings.line_hearth.bands.classical.name',
  'buildings.line_hearth.bands.classical.desc': 'buildings.line_hearth.bands.classical.desc',
  'buildings.line_monument.bands.stone.name': 'buildings.line_monument.bands.stone.name',
  'buildings.line_monument.bands.stone.desc': 'buildings.line_monument.bands.stone.desc',
  'buildings.line_monument.bands.bronze.name': 'buildings.line_monument.bands.bronze.name',
  'buildings.line_monument.bands.bronze.desc': 'buildings.line_monument.bands.bronze.desc',
  'buildings.line_monument.bands.iron.name': 'buildings.line_monument.bands.iron.name',
  'buildings.line_monument.bands.iron.desc': 'buildings.line_monument.bands.iron.desc',
  'buildings.line_monument.bands.classical.name': 'buildings.line_monument.bands.classical.name',
  'buildings.line_monument.bands.classical.desc': 'buildings.line_monument.bands.classical.desc',
  'buildings.line_survey.bands.bronze.name': 'buildings.line_survey.bands.bronze.name',
  'buildings.line_survey.bands.bronze.desc': 'buildings.line_survey.bands.bronze.desc',
  'buildings.line_survey.bands.iron.name': 'buildings.line_survey.bands.iron.name',
  'buildings.line_survey.bands.iron.desc': 'buildings.line_survey.bands.iron.desc',
  'buildings.line_survey.bands.classical.name': 'buildings.line_survey.bands.classical.name',
  'buildings.line_survey.bands.classical.desc': 'buildings.line_survey.bands.classical.desc',
  'buildings.line_workshop.bands.bronze.name': 'buildings.line_workshop.bands.bronze.name',
  'buildings.line_workshop.bands.bronze.desc': 'buildings.line_workshop.bands.bronze.desc',
  'buildings.line_workshop.bands.iron.name': 'buildings.line_workshop.bands.iron.name',
  'buildings.line_workshop.bands.iron.desc': 'buildings.line_workshop.bands.iron.desc',
  'buildings.line_workshop.bands.classical.name': 'buildings.line_workshop.bands.classical.name',
  'buildings.line_workshop.bands.classical.desc': 'buildings.line_workshop.bands.classical.desc',
  'buildings.line_council.bands.bronze.name': 'buildings.line_council.bands.bronze.name',
  'buildings.line_council.bands.bronze.desc': 'buildings.line_council.bands.bronze.desc',
  'buildings.line_council.bands.iron.name': 'buildings.line_council.bands.iron.name',
  'buildings.line_council.bands.iron.desc': 'buildings.line_council.bands.iron.desc',
  'buildings.line_council.bands.classical.name': 'buildings.line_council.bands.classical.name',
  'buildings.line_council.bands.classical.desc': 'buildings.line_council.bands.classical.desc',
  'buildings.line_aqueduct.bands.iron.name': 'buildings.line_aqueduct.bands.iron.name',
  'buildings.line_aqueduct.bands.iron.desc': 'buildings.line_aqueduct.bands.iron.desc',
  'buildings.line_aqueduct.bands.classical.name': 'buildings.line_aqueduct.bands.classical.name',
  'buildings.line_aqueduct.bands.classical.desc': 'buildings.line_aqueduct.bands.classical.desc',
  'buildings.line_guildhouse.bands.iron.name': 'buildings.line_guildhouse.bands.iron.name',
  'buildings.line_guildhouse.bands.iron.desc': 'buildings.line_guildhouse.bands.iron.desc',
  'buildings.line_guildhouse.bands.classical.name': 'buildings.line_guildhouse.bands.classical.name',
  'buildings.line_guildhouse.bands.classical.desc': 'buildings.line_guildhouse.bands.classical.desc',
  'buildings.line_amphitheater.bands.classical.name': 'buildings.line_amphitheater.bands.classical.name',
  'buildings.line_amphitheater.bands.classical.desc': 'buildings.line_amphitheater.bands.classical.desc',
  'buildings.line_academy.bands.classical.name': 'buildings.line_academy.bands.classical.name',
  'buildings.line_academy.bands.classical.desc': 'buildings.line_academy.bands.classical.desc',
  'buildings.line_provisions.bands.medieval.name': 'buildings.line_provisions.bands.medieval.name',
  'buildings.line_provisions.bands.medieval.desc': 'buildings.line_provisions.bands.medieval.desc',
  'buildings.line_dwelling.bands.medieval.name': 'buildings.line_dwelling.bands.medieval.name',
  'buildings.line_dwelling.bands.medieval.desc': 'buildings.line_dwelling.bands.medieval.desc',
  'buildings.line_wisdom.bands.medieval.name': 'buildings.line_wisdom.bands.medieval.name',
  'buildings.line_wisdom.bands.medieval.desc': 'buildings.line_wisdom.bands.medieval.desc',
  'buildings.line_hearth.bands.medieval.name': 'buildings.line_hearth.bands.medieval.name',
  'buildings.line_hearth.bands.medieval.desc': 'buildings.line_hearth.bands.medieval.desc',
  'buildings.line_monument.bands.medieval.name': 'buildings.line_monument.bands.medieval.name',
  'buildings.line_monument.bands.medieval.desc': 'buildings.line_monument.bands.medieval.desc',
  'buildings.line_survey.bands.medieval.name': 'buildings.line_survey.bands.medieval.name',
  'buildings.line_survey.bands.medieval.desc': 'buildings.line_survey.bands.medieval.desc',
  'buildings.line_workshop.bands.medieval.name': 'buildings.line_workshop.bands.medieval.name',
  'buildings.line_workshop.bands.medieval.desc': 'buildings.line_workshop.bands.medieval.desc',
  'buildings.line_council.bands.medieval.name': 'buildings.line_council.bands.medieval.name',
  'buildings.line_council.bands.medieval.desc': 'buildings.line_council.bands.medieval.desc',
  'buildings.line_aqueduct.bands.medieval.name': 'buildings.line_aqueduct.bands.medieval.name',
  'buildings.line_aqueduct.bands.medieval.desc': 'buildings.line_aqueduct.bands.medieval.desc',
  'buildings.line_guildhouse.bands.medieval.name': 'buildings.line_guildhouse.bands.medieval.name',
  'buildings.line_guildhouse.bands.medieval.desc': 'buildings.line_guildhouse.bands.medieval.desc',
  'buildings.line_amphitheater.bands.medieval.name': 'buildings.line_amphitheater.bands.medieval.name',
  'buildings.line_amphitheater.bands.medieval.desc': 'buildings.line_amphitheater.bands.medieval.desc',
  'buildings.line_academy.bands.medieval.name': 'buildings.line_academy.bands.medieval.name',
  'buildings.line_academy.bands.medieval.desc': 'buildings.line_academy.bands.medieval.desc',
  'buildings.line_windmill.bands.medieval.name': 'buildings.line_windmill.bands.medieval.name',
  'buildings.line_windmill.bands.medieval.desc': 'buildings.line_windmill.bands.medieval.desc',
  'buildings.line_keep.bands.medieval.name': 'buildings.line_keep.bands.medieval.name',
  'buildings.line_keep.bands.medieval.desc': 'buildings.line_keep.bands.medieval.desc',
  'buildings.line_provisions.bands.renaissance.name': 'buildings.line_provisions.bands.renaissance.name',
  'buildings.line_provisions.bands.renaissance.desc': 'buildings.line_provisions.bands.renaissance.desc',
  'buildings.line_dwelling.bands.renaissance.name': 'buildings.line_dwelling.bands.renaissance.name',
  'buildings.line_dwelling.bands.renaissance.desc': 'buildings.line_dwelling.bands.renaissance.desc',
  'buildings.line_wisdom.bands.renaissance.name': 'buildings.line_wisdom.bands.renaissance.name',
  'buildings.line_wisdom.bands.renaissance.desc': 'buildings.line_wisdom.bands.renaissance.desc',
  'buildings.line_hearth.bands.renaissance.name': 'buildings.line_hearth.bands.renaissance.name',
  'buildings.line_hearth.bands.renaissance.desc': 'buildings.line_hearth.bands.renaissance.desc',
  'buildings.line_monument.bands.renaissance.name': 'buildings.line_monument.bands.renaissance.name',
  'buildings.line_monument.bands.renaissance.desc': 'buildings.line_monument.bands.renaissance.desc',
  'buildings.line_survey.bands.renaissance.name': 'buildings.line_survey.bands.renaissance.name',
  'buildings.line_survey.bands.renaissance.desc': 'buildings.line_survey.bands.renaissance.desc',
  'buildings.line_workshop.bands.renaissance.name': 'buildings.line_workshop.bands.renaissance.name',
  'buildings.line_workshop.bands.renaissance.desc': 'buildings.line_workshop.bands.renaissance.desc',
  'buildings.line_council.bands.renaissance.name': 'buildings.line_council.bands.renaissance.name',
  'buildings.line_council.bands.renaissance.desc': 'buildings.line_council.bands.renaissance.desc',
  'buildings.line_aqueduct.bands.renaissance.name': 'buildings.line_aqueduct.bands.renaissance.name',
  'buildings.line_aqueduct.bands.renaissance.desc': 'buildings.line_aqueduct.bands.renaissance.desc',
  'buildings.line_guildhouse.bands.renaissance.name': 'buildings.line_guildhouse.bands.renaissance.name',
  'buildings.line_guildhouse.bands.renaissance.desc': 'buildings.line_guildhouse.bands.renaissance.desc',
  'buildings.line_amphitheater.bands.renaissance.name': 'buildings.line_amphitheater.bands.renaissance.name',
  'buildings.line_amphitheater.bands.renaissance.desc': 'buildings.line_amphitheater.bands.renaissance.desc',
  'buildings.line_academy.bands.renaissance.name': 'buildings.line_academy.bands.renaissance.name',
  'buildings.line_academy.bands.renaissance.desc': 'buildings.line_academy.bands.renaissance.desc',
  'buildings.line_windmill.bands.renaissance.name': 'buildings.line_windmill.bands.renaissance.name',
  'buildings.line_windmill.bands.renaissance.desc': 'buildings.line_windmill.bands.renaissance.desc',
  'buildings.line_keep.bands.renaissance.name': 'buildings.line_keep.bands.renaissance.name',
  'buildings.line_keep.bands.renaissance.desc': 'buildings.line_keep.bands.renaissance.desc',
  'buildings.line_printing_press.bands.renaissance.name': 'buildings.line_printing_press.bands.renaissance.name',
  'buildings.line_printing_press.bands.renaissance.desc': 'buildings.line_printing_press.bands.renaissance.desc',
  'buildings.line_observatory.bands.renaissance.name': 'buildings.line_observatory.bands.renaissance.name',
  'buildings.line_observatory.bands.renaissance.desc': 'buildings.line_observatory.bands.renaissance.desc',
  'buildings.line_provisions.bands.industrial.name': 'buildings.line_provisions.bands.industrial.name',
  'buildings.line_provisions.bands.industrial.desc': 'buildings.line_provisions.bands.industrial.desc',
  'buildings.line_dwelling.bands.industrial.name': 'buildings.line_dwelling.bands.industrial.name',
  'buildings.line_dwelling.bands.industrial.desc': 'buildings.line_dwelling.bands.industrial.desc',
  'buildings.line_wisdom.bands.industrial.name': 'buildings.line_wisdom.bands.industrial.name',
  'buildings.line_wisdom.bands.industrial.desc': 'buildings.line_wisdom.bands.industrial.desc',
  'buildings.line_hearth.bands.industrial.name': 'buildings.line_hearth.bands.industrial.name',
  'buildings.line_hearth.bands.industrial.desc': 'buildings.line_hearth.bands.industrial.desc',
  'buildings.line_monument.bands.industrial.name': 'buildings.line_monument.bands.industrial.name',
  'buildings.line_monument.bands.industrial.desc': 'buildings.line_monument.bands.industrial.desc',
  'buildings.line_survey.bands.industrial.name': 'buildings.line_survey.bands.industrial.name',
  'buildings.line_survey.bands.industrial.desc': 'buildings.line_survey.bands.industrial.desc',
  'buildings.line_workshop.bands.industrial.name': 'buildings.line_workshop.bands.industrial.name',
  'buildings.line_workshop.bands.industrial.desc': 'buildings.line_workshop.bands.industrial.desc',
  'buildings.line_council.bands.industrial.name': 'buildings.line_council.bands.industrial.name',
  'buildings.line_council.bands.industrial.desc': 'buildings.line_council.bands.industrial.desc',
  'buildings.line_aqueduct.bands.industrial.name': 'buildings.line_aqueduct.bands.industrial.name',
  'buildings.line_aqueduct.bands.industrial.desc': 'buildings.line_aqueduct.bands.industrial.desc',
  'buildings.line_guildhouse.bands.industrial.name': 'buildings.line_guildhouse.bands.industrial.name',
  'buildings.line_guildhouse.bands.industrial.desc': 'buildings.line_guildhouse.bands.industrial.desc',
  'buildings.line_amphitheater.bands.industrial.name': 'buildings.line_amphitheater.bands.industrial.name',
  'buildings.line_amphitheater.bands.industrial.desc': 'buildings.line_amphitheater.bands.industrial.desc',
  'buildings.line_academy.bands.industrial.name': 'buildings.line_academy.bands.industrial.name',
  'buildings.line_academy.bands.industrial.desc': 'buildings.line_academy.bands.industrial.desc',
  'buildings.line_windmill.bands.industrial.name': 'buildings.line_windmill.bands.industrial.name',
  'buildings.line_windmill.bands.industrial.desc': 'buildings.line_windmill.bands.industrial.desc',
  'buildings.line_keep.bands.industrial.name': 'buildings.line_keep.bands.industrial.name',
  'buildings.line_keep.bands.industrial.desc': 'buildings.line_keep.bands.industrial.desc',
  'buildings.line_printing_press.bands.industrial.name': 'buildings.line_printing_press.bands.industrial.name',
  'buildings.line_printing_press.bands.industrial.desc': 'buildings.line_printing_press.bands.industrial.desc',
  'buildings.line_observatory.bands.industrial.name': 'buildings.line_observatory.bands.industrial.name',
  'buildings.line_observatory.bands.industrial.desc': 'buildings.line_observatory.bands.industrial.desc',
  'buildings.line_rail_depot.bands.industrial.name': 'buildings.line_rail_depot.bands.industrial.name',
  'buildings.line_rail_depot.bands.industrial.desc': 'buildings.line_rail_depot.bands.industrial.desc',
  'buildings.line_conservatory.bands.industrial.name': 'buildings.line_conservatory.bands.industrial.name',
  'buildings.line_conservatory.bands.industrial.desc': 'buildings.line_conservatory.bands.industrial.desc',
};

const EFFECT_LABEL_KEYS: Record<string, TranslationKey> = {
  'buildings.effects.coinBonus': 'buildings.effects.coinBonus',
  'buildings.effects.villagerCapacity': 'buildings.effects.villagerCapacity',
  'buildings.effects.upgradeCostDiscount': 'buildings.effects.upgradeCostDiscount',
  'buildings.effects.upgradeTimeReduction': 'buildings.effects.upgradeTimeReduction',
  'buildings.effects.buildCostDiscount': 'buildings.effects.buildCostDiscount',
  'buildings.effects.buildTimeReduction': 'buildings.effects.buildTimeReduction',
  'buildings.effects.expandTimeReduction': 'buildings.effects.expandTimeReduction',
  'buildings.effects.recruitCostDiscount': 'buildings.effects.recruitCostDiscount',
  'buildings.effects.landCostDiscount': 'buildings.effects.landCostDiscount',
  'buildings.effects.activeJobSlots': 'buildings.effects.activeJobSlots',
  'buildings.effects.allJobTimeReduction': 'buildings.effects.allJobTimeReduction',
  'buildings.effects.ironHeavyUpgradeDiscount': 'buildings.effects.ironHeavyUpgradeDiscount',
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
  philosopher: 'civ.villager.role.philosopher',
  orator: 'civ.villager.role.orator',
  legion_engineer: 'civ.villager.role.legion_engineer',
  knight: 'civ.villager.role.knight',
  scribe: 'civ.villager.role.scribe',
  master_carpenter: 'civ.villager.role.master_carpenter',
  banker: 'civ.villager.role.banker',
  humanist: 'civ.villager.role.humanist',
  inventor: 'civ.villager.role.inventor',
  engineer: 'civ.villager.role.engineer',
  foreman: 'civ.villager.role.foreman',
  industrialist: 'civ.villager.role.industrialist',
};

const ERA_KEYS: Record<CivilizationEra, TranslationKey> = {
  STONE_AGE: 'eras.STONE_AGE',
  BRONZE_AGE: 'eras.BRONZE_AGE',
  IRON_AGE: 'eras.IRON_AGE',
  CLASSICAL: 'eras.CLASSICAL',
  MEDIEVAL: 'eras.MEDIEVAL',
  RENAISSANCE: 'eras.RENAISSANCE',
  INDUSTRIAL: 'eras.INDUSTRIAL',
  ELECTRIC: 'eras.ELECTRIC',
  MODERN: 'eras.MODERN',
  FUTURISTIC: 'eras.FUTURISTIC',
  INTERPLANETARY: 'eras.INTERPLANETARY',
};

function resolveActiveBand(
  defOrId: BuildingDefinition | string | null | undefined,
  level?: number
) {
  if (typeof level !== 'number' || !Number.isFinite(level) || level < 1) {
    return null;
  }
  const def =
    typeof defOrId === 'string'
      ? getBuildingDefinition(defOrId)
      : defOrId ?? null;
  if (!def?.skinBands || def.skinBands.length === 0) {
    return null;
  }
  const safeLevel = Math.floor(level);
  return (
    def.skinBands.find((b) => safeLevel >= b.minLevel && safeLevel <= b.maxLevel) ??
    def.skinBands[def.skinBands.length - 1] ??
    null
  );
}

export function getLocalizedBuildingName(
  locale: SupportedLocale,
  defOrId: BuildingDefinition | string | null | undefined,
  fallbackName?: string,
  level?: number
): string {
  const band = resolveActiveBand(defOrId, level);
  if (band && BAND_TEXT_KEY_MAP[band.nameKey]) {
    return translate(locale, BAND_TEXT_KEY_MAP[band.nameKey]);
  }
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
  fallbackDescription?: string,
  level?: number
): string {
  const band = resolveActiveBand(defOrId, level);
  if (band && BAND_TEXT_KEY_MAP[band.descKey]) {
    return translate(locale, BAND_TEXT_KEY_MAP[band.descKey]);
  }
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

export function getLocalizedEffectLabel(
  locale: SupportedLocale,
  labelKey: string
): string {
  const mapped = EFFECT_LABEL_KEYS[labelKey];
  if (mapped) {
    return translate(locale, mapped);
  }
  return labelKey;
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
