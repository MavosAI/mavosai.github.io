import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

async function findFiles(directory, extension) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (['.git', 'node_modules', 'content', 'scripts'].includes(entry.name)) {
      continue;
    }
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findFiles(path, extension)));
    } else if (entry.isFile() && extname(entry.name) === extension) {
      files.push(path);
    }
  }
  return files;
}

function internalTarget(href) {
  const withoutFragment = href.split('#', 1)[0];
  if (!withoutFragment || !withoutFragment.startsWith('/')) {
    return null;
  }
  if (withoutFragment.endsWith('/')) {
    return join(root, withoutFragment.slice(1), 'index.html');
  }
  return resolve(root, withoutFragment.slice(1));
}

const htmlFiles = await findFiles(root, '.html');
const failures = [];

for (const htmlPath of htmlFiles) {
  const html = await readFile(htmlPath, 'utf8');
  for (const required of [
    '<html lang="en">',
    '<meta name="viewport"',
    "connect-src 'self'",
    '<link rel="canonical"',
    '<main id="content"',
    'Skip to content',
    'Generated from Markdown in content/',
  ]) {
    if (!html.includes(required)) {
      failures.push(`${htmlPath}: missing ${required}`);
    }
  }

  if (/Amazon ASIN|Subcribe|Recieve/iu.test(html)) {
    failures.push(`${htmlPath}: contains legacy website copy`);
  }
  if (/\bTODO\b|\bTBD\b/iu.test(html)) {
    failures.push(`${htmlPath}: contains an unresolved placeholder`);
  }
  if (html.includes("connect-src 'none'")) {
    failures.push(`${htmlPath}: blocks same-origin discovery requests`);
  }

  for (const match of html.matchAll(/href="([^"]+)"/gu)) {
    const target = internalTarget(match[1]);
    if (!target) {
      continue;
    }
    try {
      await access(target);
    } catch {
      failures.push(`${htmlPath}: broken internal link ${match[1]}`);
    }
  }
}

for (const route of [
  '/envi/',
  '/envi/support/',
  '/envi/privacy/',
  '/envi/terms/',
  '/envi/delete-account/',
]) {
  try {
    await access(join(root, route.slice(1), 'index.html'));
  } catch {
    failures.push(`missing required public route ${route}`);
  }
}

for (const metadataPath of ['robots.txt', 'sitemap.xml', 'llms.txt']) {
  try {
    await access(join(root, metadataPath));
  } catch {
    failures.push(`missing required discovery file ${metadataPath}`);
  }
}

try {
  const robots = await readFile(join(root, 'robots.txt'), 'utf8');
  if (!robots.includes('Sitemap: https://mavos.org/sitemap.xml')) {
    failures.push('robots.txt: missing canonical sitemap URL');
  }
} catch {
  // The required-file check above reports the missing file.
}

try {
  const llms = await readFile(join(root, 'llms.txt'), 'utf8');
  if (!llms.startsWith('# MAVOS\n')) {
    failures.push('llms.txt: must start with a MAVOS heading');
  }
  for (const route of [
    '/envi/',
    '/envi/support/',
    '/envi/privacy/',
    '/envi/terms/',
    '/envi/delete-account/',
  ]) {
    if (!llms.includes(`https://mavos.org${route}`)) {
      failures.push(`llms.txt: missing public route ${route}`);
    }
  }
} catch {
  // The required-file check above reports the missing file.
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Checked ${htmlFiles.length} generated HTML pages and all internal links.`);
}
