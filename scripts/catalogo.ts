/**
 * Gera docs/CATALOGO.md: tudo o que o motor sabe fazer, lido direto do código (schemas, comentários,
 * poses, âncoras, macros de câmera e sons). É a "memória" do projeto para quem escreve episódios,
 * gente ou IA: antes de criar algo novo, procure aqui.
 *
 *   npm run catalogo            → reescreve docs/CATALOGO.md
 *   npm run catalogo -- --check → falha se o arquivo estiver desatualizado (usado nos testes)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'docs/CATALOGO.md');

const read = (rel: string) => ts.createSourceFile(rel, readFileSync(resolve(ROOT, rel), 'utf8'), ts.ScriptTarget.Latest, true);

/** Comentário JSDoc (/** ... *\/) logo antes de um nó, numa linha só. */
function doc(node: ts.Node, sf: ts.SourceFile): string {
  const text = sf.getFullText();
  const ranges = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
  const parts = ranges
    .map((r) => text.slice(r.pos, r.end))
    .filter((c) => c.startsWith('/**') || c.startsWith('//'))
    .map((c) => c.replace(/^\/\*\*|\*\/$/g, '').replace(/^\s*\/\/\s?/gm, '').replace(/^\s*\*\s?/gm, '').trim());
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** Acha `const NOME = <expr>` no arquivo. */
function findConst(sf: ts.SourceFile, name: string): { node: ts.VariableStatement; init: ts.Expression } | undefined {
  for (const st of sf.statements)
    if (ts.isVariableStatement(st))
      for (const d of st.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) return { node: st, init: d.initializer };
  return undefined;
}

/** Desce por chamadas encadeadas (z.object({...}).default(...)) até o objeto literal de campos. */
function objectFields(e: ts.Expression): ts.ObjectLiteralExpression | undefined {
  let cur: ts.Expression = e;
  for (let i = 0; i < 8; i++) {
    if (ts.isCallExpression(cur)) {
      const callee = cur.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      if ((name === 'object' || name === 'extend') && cur.arguments[0] && ts.isObjectLiteralExpression(cur.arguments[0])) return cur.arguments[0];
      cur = ts.isPropertyAccessExpression(callee) ? callee.expression : callee;
    } else if (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    else return undefined;
  }
  return undefined;
}

/** Tipo resumido de um campo zod (texto curto do código). */
function typeOf(e: ts.Expression, sf: ts.SourceFile): string {
  const t = e.getText(sf).replace(/\s+/g, ' ');
  const en = t.match(/z\.enum\(\[([^\]]*)\]\)/);
  if (en) return en[1].replace(/'/g, '').split(',').map((s) => s.trim()).join(' \\| ');
  const lit = t.match(/z\.literal\('([^']*)'\)/);
  if (lit) return `'${lit[1]}'`;
  const def = t.match(/\.default\(([^()]{1,30})\)/);
  const base = t.match(/^z\.(\w+)/)?.[1] ?? t.match(/^(\w+)/)?.[1] ?? '';
  return `${base}${def ? ` = ${def[1]}` : ''}${/\.optional\(\)/.test(t) ? '?' : ''}`;
}

function fieldsTable(sf: ts.SourceFile, constName: string): string {
  const c = findConst(sf, constName);
  const obj = c && objectFields(c.init);
  if (!obj) return `_(não encontrado: ${constName})_\n`;
  const rows = obj.properties.flatMap((p) => {
    if (ts.isSpreadAssignment(p)) return [`| …${p.expression.getText(sf)} | | campos compartilhados |`];
    if (!ts.isPropertyAssignment(p)) return [];
    const name = p.name.getText(sf);
    if (name === 'kind' || name === 'id') return [];
    return [`| \`${name}\` | ${typeOf(p.initializer, sf)} | ${doc(p, sf)} |`];
  });
  return ['| campo | tipo | o que faz |', '|---|---|---|', ...rows].join('\n') + '\n';
}

/** Chaves de um objeto literal exportado (com o comentário de cada uma). */
function objectKeys(sf: ts.SourceFile, constName: string): { key: string; doc: string }[] {
  const c = findConst(sf, constName);
  let init = c?.init;
  while (init && (ts.isAsExpression(init) || ts.isSatisfiesExpression(init))) init = init.expression;
  if (!init || !ts.isObjectLiteralExpression(init)) return [];
  return init.properties.map((p) => ({ key: p.name?.getText(sf).replace(/'/g, '') ?? p.getText(sf), doc: doc(p, sf) }));
}

const schema = read('src/episodes/schema.ts');
const actions = read('src/engine/actions.ts');
const naval = read('src/engine/navalActions.ts');
const poses = read('src/engine/anim/poses.ts');
const macros = read('src/engine/camera/macros.ts');
const synth = read('src/audio/synth.ts');

// Entidades: cada membro do EntityDef (ArmyDef, SquadDef...).
const entityUnion = findConst(schema, 'EntityDef')!.init.getText(schema);
const defNames = [...entityUnion.matchAll(/(\w+Def)\b/g)].map((m) => m[1]).filter((n) => n !== 'EntityDef');
const kindOf = (def: string) => findConst(schema, def)?.init.getText(schema).match(/kind: z\.literal\('(\w+)'\)/)?.[1] ?? def;

// Ordens por tipo de entidade.
const ACTIONS: Record<string, [ts.SourceFile, string]> = {
  army: [actions, 'ArmyAction'], squad: [actions, 'SquadAction'], vehicle: [actions, 'VehicleAction'], portal: [actions, 'PortalAction'],
  impacts: [actions, 'ImpactsAction'], tactics: [actions, 'TacticsAction'], circle: [actions, 'CircleAction'], crowd: [actions, 'CrowdAction'],
  ship: [naval, 'GalleonAction'], palisade: [actions, 'PalisadeAction'], fauna: [actions, 'FaunaAction'], boat: [naval, 'BoatAction'],
};

// Âncoras: o comentário "Âncoras: ..." de cada entidade.
const ENTITY_FILES = ['Army', 'Squad', 'Boat', 'Fauna', 'Fort', 'Galleon', 'Props', 'Ship'];
const anchors = ENTITY_FILES.flatMap((f) => {
  const text = readFileSync(resolve(ROOT, `src/engine/entities/${f}.ts`), 'utf8');
  return [...text.matchAll(/Âncoras:([^\n]*(?:\n\s*\*[^\n/]*)*)/g)].map((m) => `- **${f}**: ${m[1].replace(/\n\s*\*\s?/g, ' ').replace(/\*\/.*/, '').replace(/\s+/g, ' ').trim()}`);
});

// Poses.
const poseRows = objectKeys(poses, 'POSE_LIB').map((p) => `| \`${p.key}\` | ${p.doc} |`);

// Macros de câmera.
const macroRows = macros.statements
  .filter((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && !!s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
  .map((f) => `| \`${f.name!.text}(${f.parameters.map((p) => p.name.getText(macros)).join(', ')})\` | ${doc(f, macros)} |`);

// Sons.
const sfx = objectKeys(synth, 'SOUNDS').map((s) => s.key);
const foley = objectKeys(synth, 'FOLEY_SOUNDS').map((s) => s.key);

const md = `# Catálogo do motor

> Gerado por \`npm run catalogo\` a partir do código. **Não edite à mão**: mude o código (e os comentários \`/** */\`) e rode o comando.
> Antes de criar entidade, pose, âncora ou som novo, procure aqui se já existe.

## Entidades (\`entities: [{ id, kind, ... }]\`)

${defNames
  .map((d) => {
    const kind = kindOf(d);
    const act = ACTIONS[kind];
    return `### \`${kind}\`\n${doc(findConst(schema, d)!.node, schema)}\n\n${fieldsTable(schema, d)}${act ? `\n**Ordens por beat** (\`actions.<id>\`):\n\n${fieldsTable(act[0], act[1])}` : ''}`;
  })
  .join('\n')}
## Âncoras (alvos de câmera e de tiro: \`"id.âncora"\`)

${anchors.join('\n')}

## Poses (\`pose\` / \`poses\` de esquadrões e exércitos articulados)

| pose | o que faz |
|---|---|
${poseRows.join('\n')}

## Macros de câmera (\`src/engine/camera/macros.ts\`)

| macro | o que faz |
|---|---|
${macroRows.join('\n')}

## Beat (cada cena)

${fieldsTable(schema, 'Beat')}
## Mundo (\`world\`)

${fieldsTable(schema, 'World')}
## Sons

- **Efeitos pontuais** (\`sfx: [{ sound, at, gain }]\`): ${sfx.map((s) => `\`${s}\``).join(', ')}
- **Foley automático** (sai sozinho das ações): ${foley.map((s) => `\`${s}\``).join(', ')}
`;

if (process.argv.includes('--check')) {
  const cur = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n');
  if (cur !== md) {
    console.error('docs/CATALOGO.md está desatualizado: rode `npm run catalogo`.');
    process.exit(1);
  }
  console.log('✔ catálogo em dia');
} else {
  writeFileSync(OUT, md);
  console.log(`✔ docs/CATALOGO.md (${defNames.length} entidades, ${poseRows.length} poses, ${macroRows.length} macros, ${anchors.length} grupos de âncoras)`);
}
