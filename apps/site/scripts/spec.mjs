#!/usr/bin/env node
/**
 * Compares the words (ignoring spacing and capitals) in the Figma frames (design/figma-text.json) with the built pages, both ways.
 * Run after `pnpm build`. Exits with 1 if anything differs. See design/README.md.
 */
import { readFileSync } from 'node:fs';
const spec = JSON.parse(readFileSync('design/figma-text.json', 'utf8'));
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const norm = (s) => s.replace(/&(#?\w+);/g, (m, e) => entities[e] ?? m).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, '').toLowerCase();
/** Example values, icons and year in Figma that have no fixed text on the site. */
const example = /^(\d|\+|−|©\d+.*|privacytermscookies|exampleco,.*|brand:.*|loom:.*|thanks,alex\..*)$/;
/** On the site only: hidden states, screen reader text and FAQ answers that Figma shows closed. */
const siteOnly = JSON.parse(readFileSync('design/site-only.json', 'utf8')).map(norm);

let bad = 0;
for (const [page, texts] of Object.entries(spec)) {
  const html = readFileSync(`dist/client/${page}.html`, 'utf8').replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, '');
  const placeholders = [...html.matchAll(/placeholder="([^"]*)"/g)].map((m) => norm(m[1]));
  const blocks = html.replace(/<\/?(?:span|strong|em|a|i|b|br)\b[^>]*>/g, '').split(/<[^>]+>/).map(norm).filter(Boolean);
  const site = blocks.join('|');
  const figma = texts.map(norm);
  const missing = figma.filter((t) => !example.test(t) && !site.includes(t) && !placeholders.includes(t));
  const all = figma.join('');
  const extra = [...new Set(blocks)].filter((b) => b.length > 3 && !all.includes(b.replace(/^youget/, '')) && !siteOnly.includes(b) && !/^©\d+/.test(b));
  // A word run into a link or a filled-in value means a missing space in the .astro file.
  const glued = [...html.matchAll(/[\w.,:;](?=<(?:a |strong|em|span data-fill))/g)].map((m) => html.slice(m.index - 30, m.index + 50).replace(/\s+/g, ' '));
  console.log(`${missing.length + extra.length + glued.length ? 'DIFFERS' : 'matches'}  /${page === 'index' ? '' : page}`);
  missing.forEach((t) => console.log(`   in Figma only: ${t}`));
  extra.forEach((t) => console.log(`   on site only:  ${t}`));
  glued.forEach((t) => console.log(`   missing space:  ${t}`));
  bad += missing.length + extra.length + glued.length;
}
process.exit(bad ? 1 : 0);
