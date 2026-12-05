import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildCloud } from '../scripts/build-cloud.mjs';

test('build público mantém sitemap, links, canônicos e metadados em sincronia', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'caixa-claro-seo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await buildCloud({}, dir);
  const read = (name) => readFile(join(dir, name), 'utf8');
  const home = await read('index.html');
  const sitemap = await read('sitemap.xml');
  const robots = await read('robots.txt');
  const appDre = await read('dre.html');

  const homeUrl = new URL(home.match(/rel="canonical" href="([^"]+)"/)[1]);
  assert.ok(robots.includes(`Sitemap: ${new URL('/sitemap.xml', homeUrl)}`));
  assert.match(home, /name="google-site-verification"/);
  assert.match(appDre, /name="robots" content="noindex"/);

  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]));
  assert.equal(urls.length, 7);
  assert.equal(urls[0].href, homeUrl.href);
  assert.equal(new Set(urls.map((url) => url.href)).size, urls.length);

  const titles = new Set();
  const descriptions = new Set();
  for (const url of urls) {
    assert.equal(url.origin, homeUrl.origin);
    const isHome = url.pathname === '/';
    const html = isHome ? home : await read(url.pathname.slice(1));
    assert.ok(html.includes(`rel="canonical" href="${url.href}"`));
    assert.doesNotMatch(html, /name="robots" content="noindex"/);

    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    descriptions.add(html.match(/name="description" content="([^"]+)"/)[1]);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    if (isHome) {
      assert.equal(data.url, url.href);
    } else {
      assert.ok(home.includes(`href="${url.pathname}"`));
      assert.ok(html.includes('href="/#entrar"'));
      assert.equal(data['@graph'].find((node) => node['@type'] === 'Article').mainEntityOfPage, url.href);
    }
  }
  assert.equal(titles.size, urls.length);
  assert.equal(descriptions.size, urls.length);
});
