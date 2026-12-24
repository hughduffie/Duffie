#!/usr/bin/env node
/**
 * Publishing, in three commands. Run from apps/site.
 *
 *   pnpm golive prepare   Copies today's DNS into Cloudflare.
 *                         The live site and email are not affected. Prints the two nameservers to set.
 *   pnpm golive live      Switches hughduffie.com to this site. Refuses unless everything is ready.
 *   pnpm golive rollback  Points the domain back at the old site.
 *   pnpm golive status    Changes nothing. Says where things stand.
 *
 * Needs CLOUDFLARE_API_TOKEN with: Workers Scripts Edit, Zone Edit, DNS Edit, Workers Routes Edit,
 * Single Redirect Edit, Account Settings Read.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DOMAIN = 'hughduffie.com';
const WORKER = 'hughduffie-com'; // the name in wrangler.jsonc
const API = 'https://api.cloudflare.com/client/v4';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const ROUTE_ON = '  "routes": [{ "pattern": "hughduffie.com", "custom_domain": true }]';
const ROUTE_OFF = '  // "routes": [{ "pattern": "hughduffie.com", "custom_domain": true }]';

/** Public DNS on 23 December 2026, before the move. Mail runs on Google. */
const MAIL_AND_OTHER = [
  { type: 'MX', name: DOMAIN, content: 'aspmx.l.google.com', priority: 1 },
  { type: 'MX', name: DOMAIN, content: 'alt1.aspmx.l.google.com', priority: 5 },
  { type: 'MX', name: DOMAIN, content: 'alt2.aspmx.l.google.com', priority: 5 },
  { type: 'MX', name: DOMAIN, content: 'alt3.aspmx.l.google.com', priority: 10 },
  { type: 'MX', name: DOMAIN, content: 'alt4.aspmx.l.google.com', priority: 10 },
  { type: 'TXT', name: DOMAIN, content: 'facebook-domain-verification=wjsh0d78yzyksfve73f0vebuglnjfy' },
];
/** The old site: a Namecheap redirect to www, which is hosted by SuperHi. */
const OLD_SITE = [
  { type: 'A', name: DOMAIN, content: '192.64.119.66' },
  { type: 'CNAME', name: `www.${DOMAIN}`, content: 'hugh-duffie.superhisecure.com' },
];
const WWW_NEW = { type: 'AAAA', name: `www.${DOMAIN}`, content: '100::', proxied: true };

const stop = (msg) => {
  console.error(`\nStopped: ${msg}\n`);
  process.exit(1);
};

async function cf(path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!out.success) {
    const err = new Error(`${method} ${path}: ${res.status} ${JSON.stringify(out.errors ?? '')}`);
    err.status = res.status;
    throw err;
  }
  return out.result;
}

const setRoute = (on) => {
  const p = 'wrangler.jsonc';
  let s = readFileSync(p, 'utf8');
  if (on && s.includes(ROUTE_OFF)) s = s.replace('"observability": { "enabled": true }\n', '"observability": { "enabled": true },\n').replace(ROUTE_OFF, ROUTE_ON);
  if (!on && s.includes(ROUTE_ON) && !s.includes(ROUTE_OFF)) s = s.replace('"observability": { "enabled": true },\n', '"observability": { "enabled": true }\n').replace(ROUTE_ON, ROUTE_OFF);
  writeFileSync(p, s);
};

const zone = async () => (await cf(`/zones?name=${DOMAIN}`))[0];
const records = (id) => cf(`/zones/${id}/dns_records?per_page=500`);
const unquote = (c) => c.replace(/^"|"$/g, '').replace(/\.$/, '').toLowerCase();
const same = (a, b) => a.type === b.type && a.name === b.name && unquote(a.content) === unquote(b.content);
const isSite = (r) => [DOMAIN, `www.${DOMAIN}`].includes(r.name) && ['A', 'AAAA', 'CNAME'].includes(r.type);

async function ensure(id, wanted) {
  const have = await records(id);
  for (const w of wanted) {
    if (have.some((h) => same(h, w))) continue;
    await cf(`/zones/${id}/dns_records`, 'POST', { ttl: 1, ...(w.type === 'A' || w.type === 'CNAME' ? { proxied: false } : {}), ...w });
    console.log(`  added ${w.type} ${w.name} ${w.content}`);
  }
}

async function status() {
  const z = await zone();
  const ns = await fetch(`https://cloudflare-dns.com/dns-query?name=${DOMAIN}&type=NS`, { headers: { accept: 'application/dns-json' } }).then((r) => r.json());
  console.log(`\nZone on Cloudflare:  ${z ? z.status : 'not created'}`);
  console.log(`Nameservers now:     ${(ns.Answer ?? []).map((a) => a.data).join(', ')}`);
  const ds = await fetch(`https://cloudflare-dns.com/dns-query?name=${DOMAIN}&type=DS`, { headers: { accept: 'application/dns-json' } }).then((r) => r.json());
  const signed = (ds.Answer ?? []).some((a) => a.type === 43);
  console.log(`DNSSEC:              ${signed ? 'ON. Turn it off in Namecheap and wait a day BEFORE changing nameservers' : 'off'}`);
  if (z) {
    console.log(`Nameservers to set:  ${z.name_servers.join(', ')}`);
    const have = await records(z.id);
    const missing = MAIL_AND_OTHER.filter((w) => !have.some((h) => same(h, w)));
    console.log(`Mail records:        ${missing.length ? 'MISSING ' + missing.map((m) => m.content).join(', ') : 'all present'}`);
  }
  return z;
}

async function prepare() {
  const accounts = await cf('/accounts');
  if (accounts.length !== 1 && !process.env.CLOUDFLARE_ACCOUNT_ID) stop(`This token sees ${accounts.length} accounts. Set CLOUDFLARE_ACCOUNT_ID.`);
  const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? accounts[0].id;
  let z = await zone();
  if (!z) {
    z = await cf('/zones', 'POST', { name: DOMAIN, account: { id: account }, type: 'full' });
    console.log(`Created the ${DOMAIN} zone.`);
  }
  // Once the domain is already serving the new site, the old records must not come back.
  const live = (await records(z.id)).some((r) => same(r, WWW_NEW));
  await ensure(z.id, live ? MAIL_AND_OTHER : [...MAIL_AND_OTHER, ...OLD_SITE]);
  await status();
  console.log('\nNext: once DNSSEC has been off for a day, set those two nameservers in Namecheap (Domain List > Manage > Nameservers > Custom DNS).');
  console.log('The old site and email carry on working while that takes effect.\n');
}

async function wwwRedirect(id) {
  const phase = `/zones/${id}/rulesets/phases/http_request_dynamic_redirect/entrypoint`;
  const rule = {
    description: 'www to root',
    expression: `(http.host eq "www.${DOMAIN}")`,
    action: 'redirect',
    action_parameters: {
      from_value: { status_code: 301, preserve_query_string: true, target_url: { expression: `concat("https://${DOMAIN}", http.request.uri.path)` } },
    },
  };
  const current = await cf(phase).catch((e) => {
    if (e.status === 404) return { rules: [] };
    throw e;
  });
  const rules = (current.rules ?? []).filter((r) => r.description !== rule.description);
  await cf(phase, 'PUT', { rules: [...rules.map(({ description, expression, action, action_parameters, enabled }) => ({ description, expression, action, action_parameters, enabled })), rule] });
}

async function live() {
  const pre = spawnSync('node', ['scripts/preflight.mjs'], { encoding: 'utf8' });
  if (pre.status !== 0) stop(`the launch check found something to fix.\n${pre.stdout}`);
  const z = await status();
  if (!z) stop('run "pnpm golive prepare" first.');
  if (z.status !== 'active') stop('Cloudflare is not in charge of the domain yet. Set the nameservers in Namecheap and wait.');
  const have = await records(z.id);
  const scripts = await cf(`/accounts/${z.account.id}/workers/scripts`);
  if (!scripts.some((w) => w.id === WORKER)) stop(`Cloudflare has not built the site yet. Connect the GitHub repository first (LAUNCH.md, step 2).`);
  if (MAIL_AND_OTHER.some((w) => !have.some((h) => same(h, w)))) stop('a mail record is missing. Run "pnpm golive prepare" to put it back.');
  await wwwRedirect(z.id);
  // Only the old site's own records are removed. Anything unexpected on these names stops the switch.
  const site = have.filter(isSite).filter((r) => !same(r, WWW_NEW) && !r.meta?.read_only);
  const unknown = site.filter((r) => !OLD_SITE.some((o) => same(o, r)));
  if (unknown.length) stop(`unexpected records on the site's names: ${unknown.map((r) => `${r.type} ${r.name} ${r.content}`).join('; ')}`);
  for (const r of site) await cf(`/zones/${z.id}/dns_records/${r.id}`, 'DELETE');
  await ensure(z.id, [WWW_NEW]);
  await cf(`/accounts/${z.account.id}/workers/domains`, 'PUT', { hostname: DOMAIN, service: WORKER, zone_id: z.id, environment: 'production' });
  setRoute(true);
  console.log(`\nLive at https://${DOMAIN}. Commit and push wrangler.jsonc so later builds keep the domain.\n`);
}

async function rollback() {
  const z = await zone();
  if (!z) stop('there is no zone to roll back.');
  for (const d of await cf(`/accounts/${z.account.id}/workers/domains?zone_id=${z.id}`)) {
    if (d.hostname === DOMAIN) await cf(`/accounts/${z.account.id}/workers/domains/${d.id}`, 'DELETE');
  }
  for (const r of (await records(z.id)).filter((r) => same(r, WWW_NEW))) await cf(`/zones/${z.id}/dns_records/${r.id}`, 'DELETE');
  await ensure(z.id, OLD_SITE);
  setRoute(false);
  console.log('\nThe domain points at the old site again. Commit wrangler.jsonc.\n');
}

const command = { prepare, live, rollback, status }[process.argv[2]];
if (!command) stop('say which: prepare, live, rollback or status.');
if (!TOKEN) stop('CLOUDFLARE_API_TOKEN is not set.');
if (resolve('.') !== resolve(import.meta.dirname, '..')) stop('run this from apps/site.');
await command().catch((e) => stop(e.message));
