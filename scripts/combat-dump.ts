/**
 * Lista a agenda de combate de um episódio (tiros, acertos, mortes) — para conferir/depurar.
 *
 *   npx tsx scripts/combat-dump.ts <episodio>
 */
import { combatAgenda } from '../src/engine/combat';
import { loadEpisode } from './lib/episode';

const id = process.argv[2];
if (!id) {
  console.error('Uso: npx tsx scripts/combat-dump.ts <episodio>');
  process.exit(1);
}
const { ep, tl } = await loadEpisode(id);
const ag = combatAgenda(ep.entities, tl);
const f = (n: number) => n.toFixed(2).padStart(7);
for (const s of ag.shots)
  console.log(`beat ${String(s.beat).padStart(2)} ${f(s.t)} → ${f(s.hitAt)}  ${s.shooter}.${s.member} ${s.weapon}${s.silent ? ' (supressor)' : ''} → ${s.army ? `${s.army}.u${s.victim}` : JSON.stringify(s.aim)}  ${s.kill ? 'MATA' : s.hit ? 'raspa' : 'erra'}`);
for (const [army, ds] of ag.deaths) for (const d of ds) console.log(`morte ${army}.u${d.victim} em ${f(d.t)}: ${d.death} (lado ${d.side})`);
