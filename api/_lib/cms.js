'use strict';

/*
 * Gedeelde code voor de CMS-API (Vercel Serverless Functions).
 *
 * Instellingen (Vercel → Project → Settings → Environment Variables):
 *   CMS_PASSWORD   verplicht  het wachtwoord waarmee je inlogt op /admin
 *   GITHUB_TOKEN   verplicht  fine-grained token met "Contents: Read and write" op deze repository
 *   CMS_SECRET     optioneel  geheime sleutel voor de inlog-cookie (standaard afgeleid van GITHUB_TOKEN)
 *   GITHUB_REPO    optioneel  standaard "KhalidBaker1/KhalidBaker1.github.io"
 *   GITHUB_BRANCH  optioneel  standaard "main"
 */

const crypto = require('crypto');

const REPO = process.env.GITHUB_REPO || 'KhalidBaker1/KhalidBaker1.github.io';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const GITHUB_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
const CONTENT_PATH = 'data/content.js';

const COOKIE_NAME = 'kb_cms';
const SESSION_SECONDS = 8 * 60 * 60;
const REMEMBER_SECONDS = 30 * 24 * 60 * 60;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_CONTENT_CHARS = 1000000;
const MAX_IMAGES = 10;

const CONTENT_HEADER = `/* Inhoud van de portfolio.
 * Dit bestand wordt bijgewerkt door het CMS (admin.html). Je kunt het ook met de hand aanpassen,
 * maar zorg dan dat het geldige JSON blijft tussen de accolades.
 * Teksten met { "nl": ..., "en": ... } zijn tweetalig. In "aboutP2" maakt **tekst** iets vetgedrukt.
 */
`;

/* ---------- Fouten & antwoorden ---------- */

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Instelling uit Vercel, zonder per ongeluk meegeplakte spaties of enters
const env = (name) => String(process.env[name] || '').trim();

function configError() {
  const missing = ['CMS_PASSWORD', 'GITHUB_TOKEN'].filter((key) => !env(key));
  return missing.length ? `Het CMS is nog niet ingesteld. Ontbrekend in Vercel: ${missing.join(', ')}.` : '';
}

/* ---------- Verzoeken ---------- */

async function readJson(req) {
  // Vercel heeft de body al ingelezen; lokaal lezen we hem zelf
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
    return req.body || {};
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw httpError(413, 'Het verzoek is te groot.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

// Alleen verzoeken vanaf je eigen site accepteren (bescherming tegen CSRF)
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    return new URL(origin).host === host;
  } catch (e) {
    return false;
  }
}

function isHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

/* ---------- Inloggen & sessie ---------- */

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function passwordMatches(input) {
  const expected = env('CMS_PASSWORD');
  if (!expected || typeof input !== 'string') return false;
  return crypto.timingSafeEqual(sha256(input.trim()), sha256(expected));
}

// Veelgemaakte vergissing: het GitHub-token intypen in plaats van het wachtwoord
const looksLikeGithubToken = (input) => typeof input === 'string' && /^(github_pat_|gh[pousr]_)/.test(input.trim());

// Een nieuw wachtwoord maakt alle bestaande sessies ongeldig
function signingKey() {
  const secret = env('CMS_SECRET') || env('GITHUB_TOKEN');
  return crypto
    .createHmac('sha256', secret)
    .update('kb-cms-session-v1:' + sha256(env('CMS_PASSWORD')).toString('hex'))
    .digest();
}

function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', signingKey()).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verifySession(token) {
  if (typeof token !== 'string') return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;

  const expected = crypto.createHmac('sha256', signingKey()).update(body).digest();
  const given = Buffer.from(mac, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload && payload.exp > Date.now() / 1000 ? payload : null;
  } catch (e) {
    return null;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > -1 && part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return '';
}

function sessionCookie(req, value, maxAge) {
  const parts = [`${COOKIE_NAME}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

function startSession(req, res, remember) {
  const maxAge = remember ? REMEMBER_SECONDS : SESSION_SECONDS;
  const token = signSession({ exp: Math.floor(Date.now() / 1000) + maxAge });
  res.setHeader('Set-Cookie', sessionCookie(req, token, maxAge));
}

function endSession(req, res) {
  res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
}

function isAuthenticated(req) {
  return !configError() && Boolean(verifySession(readCookie(req, COOKIE_NAME)));
}

function requireAuth(req) {
  if (!isAuthenticated(req)) throw httpError(401, 'Je bent niet (meer) ingelogd.');
}

/* ---------- GitHub ---------- */

function githubMessage(status) {
  if (status === 401) return 'GITHUB_TOKEN in Vercel is ongeldig of verlopen.';
  if (status === 403)
    return 'GITHUB_TOKEN mag deze repository niet aanpassen. Geef het token "Contents: Read and write".';
  if (status === 404) return `Repository of bestand niet gevonden. Heeft GITHUB_TOKEN toegang tot ${REPO}?`;
  return `GitHub gaf een fout (${status}).`;
}

async function github(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${GITHUB_API}/repos/${REPO}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env('GITHUB_TOKEN')}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'kb-portfolio-cms',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw httpError(502, 'GitHub is niet bereikbaar. Probeer het zo opnieuw.');
  }

  if (res.status === 409 || (res.status === 422 && path.startsWith('/git/refs/'))) {
    throw httpError(409, 'Er is ondertussen iets anders gepubliceerd. Herlaad het CMS en probeer het opnieuw.');
  }
  if (!res.ok) throw httpError(502, githubMessage(res.status));
  return res.json();
}

/* ---------- Inhoud lezen & schrijven ---------- */

function parseContent(text) {
  const marker = text.indexOf('window.SITE_CONTENT');
  const start = text.indexOf('{', marker);
  const end = text.lastIndexOf('}');
  if (marker === -1 || start === -1 || end < start) {
    throw httpError(500, `${CONTENT_PATH} heeft niet het verwachte formaat.`);
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (e) {
    throw httpError(500, `${CONTENT_PATH} bevat geen geldige JSON.`);
  }
}

function serializeContent(data) {
  return `${CONTENT_HEADER}window.SITE_CONTENT = ${JSON.stringify(data, null, 2)};\n`;
}

async function readContentFile() {
  const ref = encodeURIComponent(BRANCH);
  return github(`/contents/${CONTENT_PATH}?ref=${ref}`);
}

// Alle iconen die in de repository staan, zodat het CMS ze als keuzelijst kan tonen
async function listIcons() {
  try {
    const entries = await github(`/contents/img/icons?ref=${encodeURIComponent(BRANCH)}`);
    return entries
      .filter((entry) => entry.type === 'file' && /\.(svg|png|jpe?g|webp|gif)$/i.test(entry.name))
      .map((entry) => `img/icons/${entry.name}`)
      .sort();
  } catch (error) {
    return []; // handig, maar niet nodig om te kunnen bewerken
  }
}

async function loadContent() {
  const [file, icons] = await Promise.all([readContentFile(), listIcons()]);
  const text = Buffer.from(file.content, 'base64').toString('utf8');
  return { data: parseContent(text), sha: file.sha, icons };
}

function validateContent(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'Ongeldige inhoud.');
  for (const key of ['learning', 'experience', 'skills', 'projects']) {
    if (data[key] != null && !Array.isArray(data[key])) throw httpError(400, `"${key}" moet een lijst zijn.`);
  }
  for (const key of ['profile', 'contact']) {
    if (data[key] != null && (typeof data[key] !== 'object' || Array.isArray(data[key]))) {
      throw httpError(400, `"${key}" moet een object zijn.`);
    }
  }
  if (JSON.stringify(data).length > MAX_CONTENT_CHARS) throw httpError(413, 'De inhoud is te groot.');
}

// Uploads mogen alleen in deze mappen, met deze bestandsnamen
const UPLOAD_FOLDERS = {
  projects: /^[a-z0-9][a-z0-9-]{0,80}\.(png|jpe?g|webp|gif)$/,
  icons: /^[a-z0-9][a-z0-9-]{0,80}\.(png|jpe?g|webp|gif|svg)$/,
};

function looksLikeImage(bytes) {
  const ascii = (start, end) => bytes.subarray(start, end).toString('latin1');
  return (
    (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') ||
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    ascii(0, 4) === 'GIF8' ||
    (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP')
  );
}

// Een SVG wordt vanaf je eigen domein geserveerd, dus er mogen geen scripts of ingesloten pagina's in zitten.
// Tekenreferenties (&#...;) zijn ook verboden: daarmee kun je "javascript:" verstoppen voor deze controle.
function isSafeSvg(text) {
  const startsAsSvg = /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE\s+svg[^>[]*>\s*)*<svg[\s>]/i.test(text);
  const dangerous =
    /<script|<foreignObject|<iframe|<embed|<object|<!ENTITY|\bon[a-z]+\s*=|javascript:|&#|data:(?!image\/(png|jpe?g|gif|webp)[;,])/i.test(
      text,
    );
  return startsAsSvg && !dangerous;
}

function validateImages(images) {
  if (images == null) return [];
  if (!Array.isArray(images) || images.length > MAX_IMAGES) throw httpError(400, 'Ongeldige afbeeldingen.');

  return images.map((image) => {
    const folder = String((image && image.folder) || 'projects');
    const name = String((image && image.name) || '');
    const base64 = String((image && image.base64) || '');
    const pattern = Object.prototype.hasOwnProperty.call(UPLOAD_FOLDERS, folder) ? UPLOAD_FOLDERS[folder] : null;
    if (!pattern || !pattern.test(name)) throw httpError(400, `Ongeldige bestandsnaam: ${name}`);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw httpError(400, `Afbeelding ${name} is beschadigd.`);

    const bytes = Buffer.from(base64, 'base64');
    const valid = name.endsWith('.svg') ? isSafeSvg(bytes.toString('utf8')) : looksLikeImage(bytes);
    if (!valid) throw httpError(400, `${name} is geen geldige of veilige afbeelding.`);
    return { path: `img/${folder}/${name}`, base64 };
  });
}

async function saveContent({ data, sha, images }) {
  validateContent(data);
  const uploads = validateImages(images);

  // Is de inhoud sinds het laden ergens anders aangepast?
  const current = await readContentFile();
  if (!sha || current.sha !== sha) {
    throw httpError(409, 'De inhoud is ondertussen ergens anders aangepast. Herlaad het CMS en probeer het opnieuw.');
  }

  // Alles in één commit: afbeeldingen + data/content.js
  const branch = encodeURIComponent(BRANCH);
  const ref = await github(`/git/ref/heads/${branch}`);
  const base = await github(`/git/commits/${ref.object.sha}`);

  const tree = [];
  for (const upload of uploads) {
    const blob = await github('/git/blobs', { method: 'POST', body: { content: upload.base64, encoding: 'base64' } });
    tree.push({ path: upload.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const contentBlob = await github('/git/blobs', {
    method: 'POST',
    body: { content: serializeContent(data), encoding: 'utf-8' },
  });
  tree.push({ path: CONTENT_PATH, mode: '100644', type: 'blob', sha: contentBlob.sha });

  const newTree = await github('/git/trees', { method: 'POST', body: { base_tree: base.tree.sha, tree } });
  const commit = await github('/git/commits', {
    method: 'POST',
    body: { message: 'CMS: inhoud van de portfolio bijgewerkt', tree: newTree.sha, parents: [ref.object.sha] },
  });
  await github(`/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: commit.sha } });

  return { sha: contentBlob.sha, commit: commit.sha };
}

/* ---------- Route-helper ---------- */

// Koppelt HTTP-methodes aan functies en zet fouten om in nette JSON-antwoorden
function route(methods) {
  return async function handler(req, res) {
    const action = methods[req.method];
    if (!action) {
      res.setHeader('Allow', Object.keys(methods).join(', '));
      return send(res, 405, { error: 'Deze methode is niet toegestaan.' });
    }

    try {
      if (req.method !== 'GET' && !isSameOrigin(req)) throw httpError(403, 'Verzoek van een andere website geweigerd.');
      const result = await action(req, res);
      return send(res, 200, result || { ok: true });
    } catch (error) {
      const status = error.status || (error instanceof SyntaxError ? 400 : 500);
      if (status >= 500) console.error(error);
      return send(res, status, { error: error.expose ? error.message : 'Er ging iets mis op de server.' });
    }
  };
}

module.exports = {
  configError,
  endSession,
  httpError,
  isAuthenticated,
  loadContent,
  looksLikeGithubToken,
  passwordMatches,
  readJson,
  requireAuth,
  route,
  saveContent,
  sleep,
  startSession,
};
