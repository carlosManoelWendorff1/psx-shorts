import type { EntityDef } from '../../episodes/schema';
import { Army } from './Army';
import { Arena } from './Arena';
import { Bear } from './Bear';
import { Critter } from './Critter';
import { Flock } from './Flock';
import { Circle } from './Circle';
import { Crowd } from './Crowd';
import { Town } from './Town';
import { Ship } from './Ship';
import { Galleon } from './Galleon';
import { Boat } from './Boat';
import { Fort } from './Fort';
import { Palisade } from './Palisade';
import { Fauna } from './Fauna';
import { Camp, Campfire, Traps } from './Props';
import { Impacts } from './Impacts';
import { Portal } from './Portal';
import { Squad } from './Squad';
import { Tactics } from './Tactics';
import type { BuildCtx, Entity } from './types';
import { Vehicle } from './Vehicle';

/** Registro de tipos de entidade. Para criar um tipo novo: schema em episodes/schema.ts + ordens em actions.ts + classe aqui. */
export function createEntity(def: EntityDef, ctx: BuildCtx): Entity {
  switch (def.kind) {
    case 'arena':
      return new Arena(def, ctx);
    case 'flock':
      return new Flock(def, ctx);
    case 'critter':
      return new Critter(def, ctx);
    case 'bear':
      return new Bear(def, ctx);
    case 'army':
      return new Army(def, ctx);
    case 'squad':
      return new Squad(def, ctx);
    case 'vehicle':
      return new Vehicle(def, ctx);
    case 'portal':
      return new Portal(def, ctx);
    case 'impacts':
      return new Impacts(def, ctx);
    case 'tactics':
      return new Tactics(def, ctx);
    case 'town':
      return new Town(def, ctx);
    case 'circle':
      return new Circle(def, ctx);
    case 'crowd':
      return new Crowd(def, ctx);
    case 'ship':
      return def.model === 'galleon' ? new Galleon(def, ctx) : new Ship(def, ctx);
    case 'palisade':
      return new Palisade(def, ctx);
    case 'fauna':
      return new Fauna(def, ctx);
    case 'traps':
      return new Traps(def, ctx);
    case 'campfire':
      return new Campfire(def, ctx);
    case 'camp':
      return new Camp(def, ctx);
    case 'fort':
      return new Fort(def, ctx);
    case 'boat':
      return new Boat(def, ctx);
  }
}
