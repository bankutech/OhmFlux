const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('../apps/web/node_modules/typescript');

const root = path.resolve(__dirname, '..');
const web = path.join(root, 'apps/web');
const dist = path.join(web, 'dist-demo');
const load = (file) => JSON.parse(fs.readFileSync(path.join(dist, 'demo-data', file + '.json'), 'utf8'));

async function main() {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  for (const entry of html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(dist, entry[1].slice(1))));
  }
  const showcase = load('showcase');
  const benchmark = load('benchmarks');
  const models = load('models');
  assert.ok(['VERIFIED', 'VERIFIED_FALLBACK'].includes(showcase.simulation.state));
  const series = showcase.simulation.series;
  assert.ok(series.x.length > 10);
  for (const data of Object.values(series.channels)) {
    assert.equal(data.length, series.x.length);
    assert.ok(data.every(Number.isFinite));
  }
  assert.equal(benchmark.available, true);
  assert.equal(benchmark.summary.manifest_id, showcase.benchmark_snapshot.manifest_id);
  assert.equal(benchmark.summary.promotion_state, showcase.benchmark_snapshot.promotion_state);
  for (const partition of ['test', 'val', 'ood']) {
    assert.ok(benchmark.summary.partitions[partition].cases.length > 0);
  }
  assert.ok(models.models.length);
  assert.equal(models.models[0].promotion_state, benchmark.summary.promotion_state);
  assert.equal(models.models[0].model_hash, models.active_model_hash);

  // Execute the actual API adapter with a mock fetch, verifying every allowed
  // path hits only the frozen JSON and local mutations fail without any fetch.
  const source = fs.readFileSync(path.join(web, 'src/lib/api.ts'), 'utf8');
  const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const requests = [];
  const module = { exports: {} };
  const fetch = async (url, init) => {
    requests.push({ url, init });
    return { ok: true, json: async () => load(path.basename(url, '.json')) };
  };
  vm.runInNewContext(javascript, { exports: module.exports, module, __OHMFLUX_PUBLIC_DEMO__: true, fetch });
  const api = module.exports.api;
  await api.showcase();
  await api.benchmarks();
  await api.models();
  assert.deepEqual(requests.map(r => r.url), ['/demo-data/showcase.json','/demo-data/benchmarks.json','/demo-data/models.json']);
  for (const operation of [
    () => api.health(), () => api.listProjects(), () => api.createProject({ name: 'test' }),
    () => api.createRun({ revision_id: 'test', analysis: { type: 'dc_op' }, mode: 'baseline' }),
    () => api.getRun('test'), () => api.updateSettings({}), () => api.createReport({ run_id: 'test' })
  ]) {
    await assert.rejects(operation(), /private local installation/);
  }
  assert.equal(requests.length, 3);
  console.log('PASS: static assets, actual measured snapshot cross-check, 3 public GETs, 7 private calls blocked without network.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
