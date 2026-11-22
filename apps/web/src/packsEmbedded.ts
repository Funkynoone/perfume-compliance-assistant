// The data packs are compiled into the app so it works from a double-click (file://), where a page cannot fetch other files.
// They are built by `npm run data:build` into packages/datapacks/out.
import ifra from '../../../packages/datapacks/out/ifra-51.json';
import allergens from '../../../packages/datapacks/out/allergens.json';
import annexes from '../../../packages/datapacks/out/eu-annexes.json';
import substances from '../../../packages/datapacks/out/substances.json';
import annexesNl from '../../../packages/datapacks/out/eu-annexes-nl.json';
import ncs from '../../../packages/datapacks/out/ifra-ncs.json';
import goldenCsv from '../../../fixtures/golden-formula.csv?raw';
import type { Packs } from './analysis';

export const embeddedPacks = { ifra, allergens, annexes, annexesNl, substances, ncs } as unknown as Packs;
export const exampleFormula: string = goldenCsv;

declare const __BUILD_DATE__: string;
export const BUILD_DATE: string = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : 'dev';
