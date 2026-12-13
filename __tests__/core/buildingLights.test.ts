import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAllBuildingDefinitions, getBuildingDefinition } from '../../src/core/civilization/buildingCatalog.ts';
import { BuildingInstance } from '../../src/core/civilization/buildingTypes.ts';
import { ConstructionJob } from '../../src/core/civilization/jobs.ts';
import {
  MAX_LIGHT_RADIUS_TILES,
  isCellIlluminated,
  resolveActiveBuildingLights,
} from '../../src/core/visuals/buildingLights.ts';

function makeBuilding(
  id: string,
  definitionId: string,
  x: number,
  y: number,
  level = 1
): BuildingInstance {
  return {
    id,
    definitionId,
    position: { x, y },
    level,
    placedAt: 1000,
  };
}

const DEFAULT_CHUNKS = [
  { id: 'c0', origin: { x: 0, y: 0 }, dimensions: { width: 4, height: 4 } },
  { id: 'c1', origin: { x: 4, y: 0 }, dimensions: { width: 4, height: 4 } },
  { id: 'c2', origin: { x: 0, y: 4 }, dimensions: { width: 4, height: 4 } },
  { id: 'c3', origin: { x: 4, y: 4 }, dimensions: { width: 4, height: 4 } },
] as const;

test('P8.1 Building Lights Catalog: target lines declare lightSource while non-light lines remain dark', () => {
  const expectedLit = [
    'line_hearth',
    'line_monument',
    'line_dwelling',
    'line_wisdom',
    'line_survey',
    'line_workshop',
    'line_council',
    'line_guildhouse',
    'line_amphitheater',
    'line_academy',
  ];
  for (const id of expectedLit) {
    const def = getBuildingDefinition(id);
    assert.ok(def?.lightSource, `${id} must declare lightSource metadata`);
    assert.ok(def.lightSource.radiusTiles > 0);
    assert.ok(def.lightSource.intensity > 0 && def.lightSource.intensity <= 1);
  }

  for (const id of ['line_provisions', 'line_aqueduct']) {
    const def = getBuildingDefinition(id);
    assert.equal(def?.lightSource, undefined, `${id} should not emit building light`);
  }

  const survey = getBuildingDefinition('line_survey')!;
  assert.equal(survey.lightSource!.minLevel, 11, 'Bronze/Iron survey stay dark while Classical Pharos Lv.11..17 lights');
  assert.equal(survey.lightSource!.maxLevel, 17);

  const hearth = getBuildingDefinition('line_hearth')!;
  const monument = getBuildingDefinition('line_monument')!;
  assert.ok(
    hearth.lightSource!.radiusTiles > monument.lightSource!.radiusTiles,
    'Campfire/hearth should cast the warmest, widest radius in Stone Age'
  );
  assert.equal(monument.lightSource!.minLevel, 11, 'Standing Stone (Lv.1..5) and Bronze Stele (Lv.6..10) stay dark');
  assert.ok(getAllBuildingDefinitions().length >= 12);
});

test('P8.1 Building Lights Resolution: respects phase activation, level cap, construction suppression, locked chunks, and residents', () => {
  const buildings: BuildingInstance[] = [
    makeBuilding('b-hearth', 'line_hearth', 1, 1, 5),
    makeBuilding('b-monument-stone', 'line_monument', 5, 1, 1),
    makeBuilding('b-monument-iron', 'line_monument', 6, 1, 11),
    makeBuilding('b-monument-classical', 'line_monument', 7, 1, 16),
    makeBuilding('b-monument-medieval', 'line_monument', 7, 2, 23),
    makeBuilding('b-dwelling', 'line_dwelling', 0, 4, 3),
    makeBuilding('b-workshop', 'line_workshop', 4, 4, 15),
    makeBuilding('b-unbuilt-hearth', 'line_hearth', 2, 2, 1),
    makeBuilding('b-locked-hearth', 'line_hearth', 10, 10, 1),
  ];

  const jobs: ConstructionJob[] = [
    {
      id: 'job-place-1',
      kind: 'place',
      status: 'ACTIVE',
      buildingId: 'b-unbuilt-hearth',
      definitionId: 'line_hearth',
      crewRequired: 1,
      totalSeconds: 600,
      remainingSeconds: 300,
      paidCoins: 0,
      createdAt: 1000,
    },
  ];

  // Morning -> 0 lights
  assert.equal(
    resolveActiveBuildingLights({
      buildings,
      jobs,
      chunks: DEFAULT_CHUNKS,
      activeResidentsCount: 2,
      skyPhase: 'morning',
      lightFactor: 0,
    }).length,
    0
  );

  // Dusk -> only activeFromPhase === 'dusk' emit (hearth, dwelling, workshop), excluding place-job & locked chunk
  const duskLights = resolveActiveBuildingLights({
    buildings,
    jobs,
    chunks: DEFAULT_CHUNKS,
    activeResidentsCount: 2,
    skyPhase: 'dusk',
    lightFactor: 0.55,
  });
  const duskIds = duskLights.map((l) => l.buildingId).sort();
  assert.deepEqual(duskIds, ['b-dwelling', 'b-hearth', 'b-workshop']);

  // Night -> Medieval Monument (Lv.23+) turns on while Stone (Lv.1..5), Bronze (Lv.6..10), Iron (Lv.11..15), and Classical Victory Column (Lv.16..22) stay dark
  const nightLights = resolveActiveBuildingLights({
    buildings,
    jobs,
    chunks: DEFAULT_CHUNKS,
    activeResidentsCount: 2,
    skyPhase: 'night',
    lightFactor: 1,
  });
  const nightIds = nightLights.map((l) => l.buildingId).sort();
  assert.deepEqual(nightIds, ['b-dwelling', 'b-hearth', 'b-monument-medieval', 'b-workshop']);

  for (const light of nightLights) {
    assert.ok(light.radiusTiles <= MAX_LIGHT_RADIUS_TILES);
    assert.ok(light.intensity > 0 && light.intensity <= 1);
  }

  // Dwelling with 0 active residents must stay dark
  const emptyVillageLights = resolveActiveBuildingLights({
    buildings,
    jobs,
    chunks: DEFAULT_CHUNKS,
    activeResidentsCount: 0,
    skyPhase: 'night',
    lightFactor: 1,
  });
  assert.equal(
    emptyVillageLights.some((l) => l.buildingId === 'b-dwelling'),
    false,
    'Dwelling must not glow when 0 residents live in settlement'
  );

  // Cell illumination helper detects villager inside vs outside light cone
  assert.equal(isCellIlluminated({ x: 1, y: 1 }, nightLights), true);
  assert.equal(isCellIlluminated({ x: 7, y: 7 }, nightLights), false);
});

test('P8.7-FIX Building Lights AnchorsByLevel: 5 lit Iron Neo-Assyrian bands resolve overflow-adjusted anchors, Monument/Guildhouse stay dark, unlisted bands center', () => {
  const buildings: BuildingInstance[] = [
    makeBuilding('ir-dwelling', 'line_dwelling', 0, 0, 11),
    makeBuilding('ir-wisdom', 'line_wisdom', 4, 0, 11),
    makeBuilding('ir-hearth', 'line_hearth', 6, 0, 11),
    makeBuilding('ir-monument', 'line_monument', 7, 0, 11),
    makeBuilding('ir-workshop', 'line_workshop', 0, 4, 6),
    makeBuilding('ir-council', 'line_council', 0, 8, 2),
    makeBuilding('ir-guildhouse', 'line_guildhouse', 4, 4, 1),
    makeBuilding('br-dwelling', 'line_dwelling', 4, 8, 6),
    makeBuilding('med-workshop-center', 'line_workshop', 8, 8, 18),
  ];
  const chunks = [
    ...DEFAULT_CHUNKS,
    { id: 'c4', origin: { x: 0, y: 8 }, dimensions: { width: 4, height: 4 } },
    { id: 'c5', origin: { x: 4, y: 8 }, dimensions: { width: 4, height: 4 } },
    { id: 'c6', origin: { x: 8, y: 8 }, dimensions: { width: 4, height: 4 } },
  ];

  const lights = resolveActiveBuildingLights({
    buildings,
    jobs: [],
    chunks,
    activeResidentsCount: 2,
    skyPhase: 'night',
    lightFactor: 1,
  });

  const byId = new Map(lights.map((l) => [l.buildingId, l]));
  assert.equal(byId.get('ir-dwelling')?.xTiles, 0 + 14 / 16);
  assert.equal(byId.get('ir-dwelling')?.yTiles, 0 + (48 - 8) / 16);
  assert.equal(byId.get('ir-wisdom')?.xTiles, 4 + 15 / 16);
  assert.equal(byId.get('ir-wisdom')?.yTiles, 0 + (40 - 16) / 16);
  assert.equal(byId.get('ir-hearth')?.xTiles, 6 + 8 / 16);
  assert.equal(byId.get('ir-hearth')?.yTiles, 0 + (19 - 8) / 16);
  assert.equal(byId.get('ir-workshop')?.xTiles, 0 + 36 / 16);
  assert.equal(byId.get('ir-workshop')?.yTiles, 4 + (40 - 16) / 16);
  assert.equal(byId.get('ir-council')?.xTiles, 0 + 32 / 16);
  assert.equal(byId.get('ir-council')?.yTiles, 8 + (52 - 24) / 16);

  // Monument (Black Obelisk) & Guildhouse (Merchants' Hall) remain dark in Iron Age
  assert.equal(byId.has('ir-monument'), false);
  assert.equal(byId.has('ir-guildhouse'), false);

  // Bronze dwelling (Lv.6) uses Bronze bandAnchor (15, 54, ov=16)
  assert.equal(byId.get('br-dwelling')?.xTiles, 4 + 15 / 16);
  assert.equal(byId.get('br-dwelling')?.yTiles, 8 + (54 - 16) / 16);

  // Medieval workshop (Lv.18) has no bandAnchor/anchorPx -> centers inside 3x2 footprint
  assert.equal(byId.get('med-workshop-center')?.xTiles, 8 + 1.5);
  assert.equal(byId.get('med-workshop-center')?.yTiles, 8 + 1);
});

