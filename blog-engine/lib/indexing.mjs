// Tells search engines about new pages and reads search performance back.
// IndexNow (Bing, Yandex, Seznam, Naver) needs only a key file on the site.
// Google: Search Console's API can submit the sitemap and report clicks; Google's Indexing API
// is limited to job postings and livestreams, so it is not used for articles.
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export async function indexNow(config, urls) {
  const key = config.indexing?.indexNowKey;
  if (!key) throw new Error('Set indexing.indexNowKey in blog.config.json and publish the key file first (blog indexnow-key).');
  if (!urls.length) return { submitted: 0 };
  const host = new URL(config.site.url).host;
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: `${config.site.url}/${key}.txt`, urlList: urls.slice(0, 10000) }),
  });
  if (![200, 202].includes(response.status)) throw new Error(`IndexNow returned HTTP ${response.status}`);
  return { submitted: urls.length, status: response.status };
}

const b64 = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

async function googleToken(scope) {
  const file = process.env.GSC_SERVICE_ACCOUNT_FILE;
  if (!file) throw new Error('Set GSC_SERVICE_ACCOUNT_FILE to the service account key file (keep it out of the repository).');
  const account = JSON.parse(await readFile(file, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: account.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key).toString('base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
  });
  if (!response.ok) throw new Error(`Google sign-in returned HTTP ${response.status}`);
  return (await response.json()).access_token;
}

function gscProperty(config) {
  return config.indexing?.gscProperty || `${config.site.url}/`;
}

export async function submitSitemap(config, sitemapUrl) {
  const token = await googleToken('https://www.googleapis.com/auth/webmasters');
  const property = encodeURIComponent(gscProperty(config));
  const response = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${property}/sitemaps/${encodeURIComponent(sitemapUrl)}`, {
    method: 'PUT', headers: { authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Search Console returned HTTP ${response.status}`);
  return { submitted: sitemapUrl };
}

export async function searchReport(config, { days = 28, dimension = 'page' } = {}) {
  const token = await googleToken('https://www.googleapis.com/auth/webmasters.readonly');
  const property = encodeURIComponent(gscProperty(config));
  const end = new Date(Date.now() - 2 * 864e5);
  const start = new Date(end.getTime() - days * 864e5);
  const response = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${property}/searchAnalytics/query`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10), dimensions: [dimension], rowLimit: 250,
      dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'contains', expression: config.blog.path + '/' }] }],
    }),
  });
  if (!response.ok) throw new Error(`Search Console returned HTTP ${response.status}`);
  return (await response.json()).rows || [];
}
