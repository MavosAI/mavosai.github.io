# MAVOS public website

This repository publishes the static website at [mavos.org](https://mavos.org/).

Markdown in `content/` is canonical. `npm run build` renders the public HTML companions, the sitemap, `robots.txt`, and `llms.txt`. Generated files are committed so GitHub Pages can serve the site without a server-side runtime.

## Local development

Requires Node.js 20 or newer.

```sh
npm ci
npm run build
npm run serve
```

Open `http://127.0.0.1:4173/`, then run the static checks in another terminal:

```sh
npm run check
```

## Publishing rules

- Keep product, support, privacy, terms, and account-deletion facts aligned with the Envi repository's accepted architecture and shipped behavior.
- Do not add analytics, advertising, session replay, tracking pixels, or third-party scripts without an explicit privacy decision.
- Do not publish company documents, identity details, bank information, credentials, recovery material, or other private Publisher evidence.
- Privacy and terms changes require MAVOS legal review before production publication.
