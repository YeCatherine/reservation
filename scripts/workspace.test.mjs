// Architecture rules for the Nx project graph. Run: node --test scripts/workspace.test.mjs
// Every project carries a type:* tag (app, service, lib) and a platform:* tag;
// these tests read the graph Nx builds from imports, package.json and
// project.json, so a new import that breaks a rule fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function projectGraph() {
  const out = join(mkdtempSync(join(tmpdir(), 'nx-graph-')), 'graph.json');
  execFileSync('npx', ['nx', 'graph', `--file=${out}`], {
    cwd: ROOT,
    stdio: 'ignore',
    env: { ...process.env, NX_DAEMON: 'false', NX_NO_CLOUD: 'true' },
  });
  return JSON.parse(readFileSync(out, 'utf8')).graph;
}

const graph = projectGraph();
const tag = (name, prefix) =>
  graph.nodes[name].data.tags
    .find((t) => t.startsWith(prefix + ':'))
    ?.slice(prefix.length + 1);

// The web app is the root project ("."), and Nx records no edge for a
// relative import into it (`../../src/...`), the way the native app once
// reached the web app's code. So each nested project's own relative imports
// that leave its folder are added here, owned by the deepest project root
// that contains the file they point at.
const roots = Object.entries(graph.nodes)
  .map(([name, node]) => ({ name, root: node.data.root }))
  .sort((a, b) => b.root.length - a.root.length);
const ownerOf = (file) =>
  roots.find(
    ({ root }) => root === '.' || file === root || file.startsWith(root + '/')
  ).name;
const SKIP = new Set(['node_modules', 'dist', 'vendor', 'assets']);
function* sourceFiles(dir) {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.(c|m)?(t|j)sx?$/.test(entry.name)) yield path;
  }
}
const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"](\.{1,2}\/[^'"]+)['"]/gm;
const relativeEdges = roots
  .filter(({ root }) => root !== '.')
  .flatMap(({ name, root }) =>
    [...sourceFiles(root)].flatMap((file) =>
      [...readFileSync(join(ROOT, file), 'utf8').matchAll(SPECIFIER)]
        .map((m) => posix.normalize(posix.join(posix.dirname(file), m[1])))
        .filter((to) => to !== root && !to.startsWith(root + '/'))
        .map((to) => ({ source: name, target: ownerOf(to) }))
    )
  );

const edges = [
  ...Object.entries(graph.dependencies).flatMap(([source, deps]) =>
    deps
      .filter((d) => graph.nodes[d.target])
      .map((d) => ({ source, target: d.target }))
  ),
  ...relativeEdges,
];
const deps = (name) =>
  edges.filter((e) => e.source === name).map((e) => e.target);

test('every client, service and library is one Nx project', () => {
  assert.deepEqual(Object.keys(graph.nodes).sort(), [
    '@reservation/api',
    '@reservation/booking-contract',
    '@reservation/booking-remote',
    '@reservation/core',
    'reservation-mobile',
    'reservation-web',
  ]);
});

test('every project is tagged with its kind and platform', () => {
  for (const name of Object.keys(graph.nodes)) {
    assert.match(
      tag(name, 'type') ?? '',
      /^(app|service|lib)$/,
      `${name} has a type:* tag`
    );
    assert.ok(tag(name, 'platform'), `${name} has a platform:* tag`);
  }
});

test('libraries depend only on libraries', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') === 'lib')
      assert.equal(tag(target, 'type'), 'lib', `${source} -> ${target}`);
  }
});

test('services never depend on apps', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') === 'service')
      assert.notEqual(tag(target, 'type'), 'app', `${source} -> ${target}`);
  }
});

test('apps are peers: only the booking remote embeds another app (the web booking screen)', () => {
  for (const { source, target } of edges) {
    if (tag(source, 'type') !== 'app' || tag(target, 'type') !== 'app')
      continue;
    assert.deepEqual(
      [source, target],
      ['@reservation/booking-remote', 'reservation-web'],
      `${source} -> ${target}`
    );
  }
});

test('the host and the booking remote meet only through @reservation/booking-contract', () => {
  assert.ok(deps('reservation-web').includes('@reservation/booking-contract'));
  assert.ok(
    deps('@reservation/booking-remote').includes(
      '@reservation/booking-contract'
    )
  );
  assert.ok(
    !deps('reservation-web').includes('@reservation/booking-remote'),
    'the web app does not import the remote'
  );
});

test('web and mobile share rules only through @reservation/core', () => {
  assert.ok(deps('reservation-web').includes('@reservation/core'));
  assert.ok(deps('reservation-mobile').includes('@reservation/core'));
  for (const target of deps('reservation-mobile')) {
    assert.notEqual(
      tag(target, 'platform'),
      'web',
      `mobile does not import web code: reservation-mobile -> ${target}`
    );
  }
});

// Forma is a separate design system: both apps install the same packed,
// versioned tarball, pinned by the integrity hash in each lockfile. There
// is no in-repo copy to drift from the standalone design system.
test('web and mobile install the same checksum-pinned Forma tarball', () => {
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
  const spec = (pkg) => pkg.dependencies['@forma/ui'];
  const web = read('package.json');
  const mobile = read('mobile/package.json');
  const target = (dir, pkg) =>
    resolve(ROOT, dir, spec(pkg).replace(/^file:/, ''));
  const tarball = target('.', web);
  assert.equal(tarball, target('mobile', mobile), 'same tarball file');
  assert.ok(existsSync(tarball), 'the tarball is vendored in the repo');
  const sha512 =
    'sha512-' +
    createHash('sha512').update(readFileSync(tarball)).digest('base64');
  for (const lock of ['package-lock.json', 'mobile/package-lock.json']) {
    assert.equal(
      read(lock).packages['node_modules/@forma/ui'].integrity,
      sha512,
      `${lock} pins the tarball's checksum`
    );
  }
  assert.ok(
    !existsSync(join(ROOT, 'packages/forma')),
    'no in-repo copy of the design system'
  );
});

// Local settings live in an untracked .env; .env.example is the committed
// template. A tracked .env would put whatever a developer typed there (an
// API key one day) into every clone.
test('no .env file is committed; .env.example is the template', () => {
  const git = (...args) =>
    execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  const tracked = git('ls-files', '-z')
    .split('\0')
    .filter((path) => /^\.env(\..+)?$/.test(posix.basename(path)))
    .filter((path) => posix.basename(path) !== '.env.example');
  assert.deepEqual(tracked, [], 'tracked environment files');
  assert.ok(existsSync(join(ROOT, '.env.example')), '.env.example exists');
  for (const path of ['.env', '.env.local', 'mobile/.env']) {
    assert.doesNotThrow(
      () => git('check-ignore', '-q', '--no-index', path),
      `${path} is ignored`
    );
  }
});
