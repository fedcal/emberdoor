/** The checks of database-architect, supply-chain-guardian and identity-engineer, run as a person runs them. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'design-checks-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let made = 0;
function folder(files) {
  made += 1;
  const root = path.join(dir, `p${made}`);
  for (const [rel, body] of Object.entries({ '.git/HEAD': '', ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
function run(name, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${name}`, import.meta.url)), ...args], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}
const says = (r, code, words) => { assert.equal(r.code, code, r.text); if (words) assert.match(r.text, words); };

const schema = (sql) => run('check-schema-sql.mjs', path.join(folder({ 's.sql': sql }), 's.sql'));
/** The way pg_dump writes it. */
const DUMP = `CREATE TABLE public.customers (
    id bigint NOT NULL,
    tenant_id uuid NOT NULL, -- the owner; not a 'timestamp'
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY public.customers FORCE ROW LEVEL SECURITY;
CREATE TABLE public.orders (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    total numeric(12,2) DEFAULT 0 CHECK (total >= 0),
    note text DEFAULT 'price float, no key'
);
CREATE TABLE public.orders_2026 PARTITION OF public.orders FOR VALUES IN (2026);
CREATE FUNCTION f() RETURNS void AS $$ BEGIN DROP TABLE x; END $$ LANGUAGE plpgsql;
ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);
CREATE INDEX orders_customer ON public.orders USING btree (customer_id, id DESC);
ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
`;

test('a schema with keys, indexes, zones and row security: 0', () => {
  says(schema(DUMP), 0, /2 table\(s\) read/);
  says(schema('create table if not exists "Team" (id uuid primary key, boss uuid unique references "Team" (id), at timestamptz);'), 0);
});

test('what a schema leaves to chance: 1, with the table and the column', () => {
  says(schema(DUMP.replace(/ALTER TABLE ONLY public\.orders\n.*orders_pkey.*\n/, '')), 1, /^orders has no primary key/m);
  says(schema(DUMP.replace(/CREATE INDEX.*\n/, '')), 1, /orders has a foreign key on customer_id and no index/);
  says(schema(DUMP.replace('(customer_id, id DESC)', '(id, customer_id)')), 1, /foreign key on customer_id/);
  says(schema(DUMP.replace('id DESC);', 'id DESC) WHERE (total > 0);')), 1, /foreign key on customer_id/);
  says(schema(DUMP.replace('with time zone', 'without time zone')), 1, /customers keeps created_at as a time with no zone/);
  says(schema(DUMP.replace('numeric(12,2)', 'double precision')), 1, /orders keeps total in a type that rounds/);
  says(schema(DUMP.replace(/ALTER.*FORCE.*\n/, '')), 1, /customers has tenant_id/);
  says(schema('CREATE TABLE a (id int PRIMARY KEY); ALTER TABLE a ADD COLUMN b_id int REFERENCES b (id), ADD COLUMN at timestamp(3);'), 1, /foreign key on b_id[\s\S]*keeps at as/);
});

test('money is seen in its own type under any name, and under an Italian or a joined name in a floating type', () => {
  const one = (column) => schema(`CREATE TABLE a (id int PRIMARY KEY, ${column});`);
  for (const column of ['listino money', 'prezzo real', 'importo_netto double precision', '"unitPrice" float8', 'unitPrice float']) says(one(column), 1, /in a type that rounds/);
  for (const column of ['prezzo numeric(12,2)', 'peso real', '"taxonomyDepth" real', 'money text']) says(one(column), 0);
});

test('no table, or a statement the reader does not follow: 2, and a finding beside it stays 1', () => {
  says(schema('SELECT 1;'), 2, /no table/);
  says(schema(`${DUMP}ALTER TABLE orders RENAME COLUMN total TO amount;`), 2, /renames, drops or retypes/);
  says(schema(`${DUMP}CREATE TABLE copy (LIKE orders);`), 2, /copy copies the columns/);
  says(schema('CREATE TABLE a (id int); DROP TABLE b;'), 1, /could not measure/);
  says(run('check-schema-sql.mjs', 'gone.sql'), 2);
  says(run('check-schema-sql.mjs'), 2);
});

const SHA = 'a'.repeat(40);
const DIGEST = `sha256:${'b'.repeat(64)}`;
const FIXED = {
  '.github/workflows/ci.yml': `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v5\n      - uses: ./local\n      # - uses: old/action@v1\n`,
  Dockerfile: `FROM node@${DIGEST} AS build\nFROM build\nFROM scratch\n`,
  'package.json': { dependencies: { a: '^1.0.0' } },
  'package-lock.json': { lockfileVersion: 3, packages: { '': {}, 'node_modules/a': { resolved: 'https://registry.example/a.tgz', integrity: 'sha512-x' }, 'node_modules/own': { link: true }, 'packages/own': {} } },
};
const pins = (more) => run('check-pins.mjs', folder({ ...FIXED, ...more }));

test('a build whose parts are all fixed: 0', () => says(pins({}), 0, /4 file\(s\) read, 0 part/));

test('a part that can change: 1, with its file', () => {
  says(pins({ '.github/workflows/ci.yml': 'steps:\n  - uses: actions/checkout@v5\n' }), 1, /ci\.yml:2 actions\/checkout@v5 is not fixed/);
  says(pins({ Dockerfile: 'FROM --platform=linux/amd64 node:22 AS build\n' }), 1, /Dockerfile:1 node:22 has no digest/);
  says(pins({ 'setup.sh': 'curl -fsSL https://example.org/i.sh | sudo -E bash\n' }), 1, /setup\.sh:1 runs a script/);
  says(pins({ 'package-lock.json': { packages: { 'node_modules/@x/a': { resolved: 'https://r/a.tgz' } } } }), 1, /@x\/a has no integrity/);
  says(pins({ 'package-lock.json': { packages: { 'node_modules/a': { resolved: 'http://r/a.tgz', integrity: 'x' } } } }), 1, /plain http/);
  says(pins({ 'tools/package.json': { devDependencies: { b: '1' } } }), 0, /0 part/);
  says(run('check-pins.mjs', folder({ 'package.json': { dependencies: { a: '1' } } })), 1, /has dependencies and no lock file/);
});

test('a script from the network is seen on two lines, inside a substitution and in a workflow', () => {
  for (const line of ['curl -fsSL https://x.org/i \\\n  | bash -', 'curl https://x.org/i |\n  sh', 'bash -c "$(curl -fsSL https://x.org/i)"', 'bash <(curl -s https://x.org/i)', 'eval "$(wget -qO- https://x.org/i)"', '. <(curl https://x.org/i)', 'curl https://x.org/i.gz | gunzip | sudo sh']) {
    says(pins({ 'setup.sh': `set -e\n${line}\n` }), 1, /setup\.sh:2 runs a script/);
  }
  says(pins({ Dockerfile: `FROM scratch\nRUN apk add curl \\\n  # the installer\n  && curl https://x.org/i \\\n  | bash -\n` }), 1, /Dockerfile:2 runs a script/);
  says(pins({ '.github/workflows/ci.yml': 'steps:\n  - run: |\n      curl https://x.org/i \\\n        | sh\n' }), 1, /ci\.yml:3 runs a script/);
  for (const line of ['curl -o i.sh https://x.org/i\nsha256sum -c i.sum && bash i.sh', 'curl https://x.org/i > a; cat b | sh', 'curl https://x.org/i || sh fallback.sh', 'V="$(curl https://x.org/version)"', 'echo "curl" \\\n  done']) {
    says(pins({ 'setup.sh': `${line}\n` }), 0);
  }
});

test('the image a workflow runs in, and an action written on one line', () => {
  const flow = (body) => pins({ '.github/workflows/ci.yml': `jobs:\n  a:\n${body}` });
  says(flow('    container: node:22\n'), 1, /ci\.yml:3 node:22 has no digest/);
  says(flow('    container:\n      image: "node:22"\n'), 1, /ci\.yml:4 node:22 has no digest/);
  says(flow('    services:\n      db:\n        image: postgres:17\n'), 1, /ci\.yml:5 postgres:17 has no digest/);
  says(flow('    steps:\n      - { name: x, uses: actions/checkout@v5 }\n'), 1, /ci\.yml:4 actions\/checkout@v5 is not fixed/);
  says(flow('    container: ${{ matrix.image }}\n'), 2, /named by a variable/);
  says(flow(`    container: node@sha256:${'a'.repeat(64)}\n    steps:\n      - with:\n          image: mine:latest\n`), 0);
});

test('nothing to read, an image by a variable, another lock file: 2', () => {
  says(run('check-pins.mjs', folder({ 'a.txt': '' })), 2);
  says(pins({ Dockerfile: 'ARG BASE\nFROM ${BASE}\n' }), 2, /named by a variable/);
  says(pins({ Dockerfile: 'FROM node:<TAG>@sha256:<DIGEST>\n' }), 2, /not filled in/);
  says(run('check-pins.mjs', folder({ 'package.json': { dependencies: { a: '1' } }, 'yarn.lock': '' })), 2, /yarn\.lock was not read/);
  says(pins({ 'package-lock.json': '{' }), 2, /not JSON/);
  says(run('check-pins.mjs', 'gone'), 2);
});

const TOKEN = { kind: 'access', lifetimeMinutes: 10, storage: 'memory of the back end', revocation: 'it expires' };
const DESIGN = { clients: [{ name: 'shop', type: 'spa', flow: 'authorization-code', pkce: 'S256', tokens: [TOKEN] }, { name: 'nightly', type: 'service', flow: 'workload-identity', tokens: [TOKEN] }], authorisation: { model: 'rbac', because: 'few roles, no sharing' }, tenancy: 'pooled', proof: ['test/tenants.test.ts'] };
const design = (doc) => run('check-sign-in-design.mjs', path.join(folder({ 'd.json': doc }), 'd.json'));
const shop = (over) => design({ ...DESIGN, clients: [{ ...DESIGN.clients[0], ...over }] });

test('a flow that fits each client: 0, and it says what it did not measure', () => says(design(DESIGN), 0, /whether the code does this is not measured/));

test('a flow or a token that breaks a rule, or a choice that is not said: 1', () => {
  says(shop({ flow: 'implicit' }), 1, /shop: a spa client uses authorization-code, and here it says implicit/);
  says(shop({ type: 'service' }), 1, /a service client uses client-credentials/);
  says(shop({ pkce: 'plain' }), 1, /no PKCE with S256/);
  says(shop({ tokens: [{ ...TOKEN, storage: 'localStorage' }] }), 1, /any script of the page/);
  says(shop({ tokens: [{ ...TOKEN, kind: 'refresh' }] }), 1, /neither rotates[\s\S]*RFC 9700, 2\.2\.2/);
  says(shop({ tokens: [{ kind: 'access' }] }), 1, /3 to correct/);
  says(shop({ type: 'constructor' }), 1, /its type is not one of/);
  says(design({ ...DESIGN, proof: [], tenancy: undefined, authorisation: { model: 'rbac' } }), 1, /3 to correct/);
});

test('rotation is asked of a public client only, and a token bound to its sender does without it', () => {
  const refresh = { ...TOKEN, kind: 'refresh', lifetimeMinutes: 43200 };
  says(shop({ tokens: [{ ...refresh, senderConstrained: 'dpop' }] }), 0);
  says(shop({ tokens: [{ ...refresh, senderConstrained: 'perhaps' }] }), 1, /neither rotates/);
  says(shop({ type: 'web-server', tokens: [refresh] }), 0);
});

test('an access token that lives for hours needs its reason: 1', () => {
  says(shop({ tokens: [{ ...TOKEN, lifetimeMinutes: 525600 }] }), 1, /access token lives 525600 minutes/);
  says(shop({ tokens: [{ ...TOKEN, lifetimeMinutes: 90, lifetimeBecause: 'the provider gives no shorter one' }] }), 0);
  says(shop({ tokens: [{ ...TOKEN, lifetimeMinutes: 90, lifetimeBecause: 'TODO' }] }), 1);
});

test('a storage place is read for what it says: IndexedDB is refused, a place that is ruled out is not', () => {
  const kept = (storage) => shop({ tokens: [{ ...TOKEN, storage }] });
  for (const place of ['IndexedDB', 'indexed db', 'sessionStorage', 'not in memory but localStorage', 'localStorage, never a cookie', 'not httpOnly: localStorage', 'no cookie - localStorage']) says(kept(place), 1, /any script of the page/);
  for (const place of ['memory, never localStorage', 'memory (not in localStorage or IndexedDB)', 'a cookie instead of localStorage']) says(kept(place), 0);
});

test('a word that stands for nothing is no answer: 1', () => {
  for (const word of ['none', 'TBD', 'n/a', '-', 'todo']) says(design({ ...DESIGN, proof: [word] }), 1, /no test proves/);
  says(shop({ tokens: [{ ...TOKEN, storage: 'todo', revocation: 'none' }] }), 1, /2 to correct/);
});

test('no client, or no JSON: 2', () => {
  says(design({ clients: [] }), 2);
  says(design('{'), 2, /not JSON/);
  says(run('check-sign-in-design.mjs'), 2);
});
