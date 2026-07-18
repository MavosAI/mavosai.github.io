import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const contentRoot = join(root, 'content');
const siteOrigin = 'https://mavos.org';

marked.use({
  gfm: true,
  breaks: false,
});

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function parseFrontMatter(source, sourcePath) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/u);
  if (!match) {
    throw new Error(`${sourcePath} must start with YAML-style front matter`);
  }

  const metadata = {};
  for (const line of match[1].split(/\r?\n/u)) {
    const separator = line.indexOf(':');
    if (separator < 1) {
      throw new Error(`${sourcePath} has invalid front matter: ${line}`);
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    metadata[key] = value;
  }

  for (const key of ['title', 'description', 'path', 'eyebrow']) {
    if (!metadata[key]) {
      throw new Error(`${sourcePath} is missing front matter field ${key}`);
    }
  }
  if (!metadata.path.startsWith('/') || !metadata.path.endsWith('/')) {
    throw new Error(`${sourcePath} path must begin and end with /`);
  }

  return { metadata, markdown: match[2].trim() };
}

async function findMarkdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findMarkdownFiles(path)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(path);
    }
  }
  return files.sort();
}

function navItem(href, label, pagePath) {
  const current =
    href === '/'
      ? pagePath === '/'
      : href === '/envi/support/'
        ? pagePath === href
        : pagePath.startsWith(href) && pagePath !== '/envi/support/';
  return `<a href="${href}"${current ? ' aria-current="page"' : ''}>${label}</a>`;
}

function pageTemplate(page, body) {
  const title = page.path === '/' ? page.title : `${page.title} - MAVOS`;
  const canonical = `${siteOrigin}${page.path}`;
  const notice = page.notice
    ? `<div class="notice" role="note"><strong>Release status</strong><p>${escapeHtml(page.notice)}</p></div>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="theme-color" content="#f5f5f7">
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'">
    <meta name="description" content="${escapeHtml(page.description)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="MAVOS">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(page.description)}">
    <meta property="og:url" content="${canonical}">
    <title>${escapeHtml(title)}</title>
    <link rel="canonical" href="${canonical}">
    <link rel="icon" href="/assets/images/favicon.ico" sizes="any">
    <link rel="apple-touch-icon" href="/assets/images/apple-touch-icon.png">
    <link rel="stylesheet" href="/assets/css/site.css">
  </head>
  <body>
    <!-- Generated from Markdown in content/. Do not edit this HTML directly. -->
    <a class="skip-link" href="#content">Skip to content</a>
    <header class="site-header">
      <div class="nav-shell">
        <a class="brand" href="/">
          <span class="brand-mark" aria-hidden="true">M</span>
          <span>MAVOS</span>
        </a>
        <nav aria-label="Primary navigation">
          ${navItem('/', 'Home', page.path)}
          ${navItem('/envi/', 'Envi', page.path)}
          ${navItem('/envi/support/', 'Support', page.path)}
        </nav>
      </div>
    </header>
    <main id="content" class="page-shell">
      <header class="page-heading">
        <p class="eyebrow">${escapeHtml(page.eyebrow)}</p>
        <h1>${escapeHtml(page.title)}</h1>
        <p class="lede">${escapeHtml(page.description)}</p>
      </header>
      ${notice}
      <article class="prose${page.kind ? ` prose--${escapeHtml(page.kind)}` : ''}">
${body}
      </article>
    </main>
    <footer class="site-footer">
      <div class="footer-shell">
        <div>
          <strong>MAVOS Company Limited</strong>
          <p>Independent software, thoughtfully made.</p>
        </div>
        <nav aria-label="Legal and support">
          <a href="/envi/support/">Support</a>
          <a href="/envi/privacy/">Privacy</a>
          <a href="/envi/terms/">Terms</a>
          <a href="/envi/delete-account/">Delete account</a>
        </nav>
      </div>
    </footer>
  </body>
</html>
`.replace(/[ \t]+$/gmu, '');
}

function outputPathFor(route) {
  return route === '/'
    ? join(root, 'index.html')
    : join(root, route.slice(1), 'index.html');
}

const sourceFiles = await findMarkdownFiles(contentRoot);
const pages = [];
const routes = new Set();

for (const sourcePath of sourceFiles) {
  const source = await readFile(sourcePath, 'utf8');
  const { metadata, markdown } = parseFrontMatter(
    source,
    relative(root, sourcePath),
  );
  if (routes.has(metadata.path)) {
    throw new Error(`Duplicate route ${metadata.path}`);
  }
  routes.add(metadata.path);
  pages.push(metadata);

  const outputPath = outputPathFor(metadata.path);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, pageTemplate(metadata, marked.parse(markdown)), 'utf8');
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((page) => `  <url><loc>${siteOrigin}${page.path}</loc></url>`).join('\n')}
</urlset>
`;
await writeFile(join(root, 'sitemap.xml'), sitemap, 'utf8');
await writeFile(
  join(root, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${siteOrigin}/sitemap.xml\n`,
  'utf8',
);

const llms = `# MAVOS

> MAVOS Company Limited builds focused software, starting with Envi.

## Public pages

${pages
  .map(
    (page) =>
      `- [${page.title}](${siteOrigin}${page.path}): ${page.description}`,
  )
  .join('\n')}
`;
await writeFile(join(root, 'llms.txt'), llms, 'utf8');

console.log(`Built ${pages.length} pages from ${sourceFiles.length} Markdown files.`);
