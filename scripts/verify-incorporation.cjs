const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const path = require('node:path');

const sourceDir = process.argv[2] || 'C:/Users/user/Downloads';
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/shared/lib/companyIncorporation.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, context);
const app = context.exports;
const plain = value => JSON.parse(JSON.stringify(value));
let documents = 0;
for (const [country, filename] of [
  ['Algérie', 'JurisWoo_Creation_Entreprises_Algerie_FINAL_2026.html'],
  ['France', 'preview (6).html'],
]) {
  const html = fs.readFileSync(path.join(sourceDir, filename), 'utf8');
  // Evaluate only the literal reference object, never the HTML's UI code.
  const literal = html.match(/const forms\s*=\s*([\s\S]*?)\nlet current/)[1].trim().replace(/;$/, '');
  const forms = vm.runInNewContext(`(${literal})`);
  let sources;
  if (country === 'Algérie') {
    sources = {};
    vm.runInNewContext(html.match(/const SOURCES=([\s\S]*?)const forms=/)[0].replace('const forms=', '') +
      html.match(/function sourceFor\(type\)\{[\s\S]*?\n\}/)[0] + ';this.sources=SOURCES', sources);
    for (const [key, value] of Object.entries(sources.sources)) assert.equal(app.ALGERIA_SOURCES[key], value);
    assert.deepEqual(plain(app.ALGERIA_OFFICIAL_SOURCES.map(s => s.url)), Object.values(sources.sources));
  }
  for (const [key, reference] of Object.entries(forms)) {
    const form = key === 'MICRO' ? 'Micro' : key;
    const actual = app.getWorkflow(country, form);
    for (const field of country === 'France' ? ['questions', 'steps'] : ['conditions', 'steps', 'law']) {
      assert.deepEqual(plain(actual[field]), plain(reference[field]), `${country}/${key}/${field}`);
    }
    const tuples = actual.docs.map(d => country === 'France'
      ? [d.name, d.status, d.description] : [d.name, d.description, d.sourceKey]);
    assert.deepEqual(plain(tuples), plain(reference.docs), `${country}/${key}/docs`);
    documents += tuples.length;
    if (sources) {
      for (const doc of actual.docs) assert.equal(app.sourceForDoc(doc.sourceKey), sources.sourceFor(doc.sourceKey));
      assert.ok(actual.fiscal.startsWith(reference.fiscal), `${key}: original fiscal text retained`);
      assert.match(actual.fiscal, /TAP/);
      assert.match(actual.fiscal, /TLS/);
    }
    const steps = app.getSteps(country, form);
    const kinds = steps.map(app.classifyStep);
    assert.deepEqual(plain(kinds.slice(0, 2)), ['project', 'legalForm']);
    assert.ok(!kinds.includes('generic'), `${country}/${key}: all navigation steps render functional content`);
    for (const kind of ['documents', 'payment', 'finalization']) assert.ok(kinds.includes(kind), `${key}: ${kind}`);
    assert.equal(kinds.at(-1), 'finalization');
    if (country === 'France') for (const kind of ['mandate', 'formule']) assert.ok(kinds.includes(kind));
    else assert.ok(kinds.includes('fiscalFormalities'), `${key}: fiscal information reachable`);
    console.log(`PASS ${country}/${key}: exact content, ${tuples.length} documents, functional navigation`);
  }
}
console.log(`PASS 11 forms / ${documents} documents / all official source mappings`);
