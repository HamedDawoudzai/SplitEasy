# Third-Party Notices

The MIT license in [`LICENSE`](LICENSE) covers the original SplitEasy source
code in this repository. It does **not** cover the third-party packages listed
below, which remain under their own licenses.

## What is in this repository

This repository contains **no vendored third-party source code, fonts, images,
icons, logos, screenshots, illustrations or templates**. Its user interface
uses Tailwind CSS utility classes and the operating system's default font
stack. There is no favicon or other binary asset in the repository or its
history.

Third-party software is used only as npm dependencies. They are declared in
`package.json`, pinned in `package-lock.json`, and downloaded by
`npm ci` into `node_modules/` (which is not committed). Each package ships its
own license file inside `node_modules/<package>/`.

## Direct dependencies

| Package | Version (lockfile) | License | Used for |
| --- | --- | --- | --- |
| next | 15.5.29 | MIT | Web framework (App Router, build, server) |
| react, react-dom | 19.3.x | MIT | UI rendering |
| next-auth | 4.24.15 | ISC | Credentials-based session handling |
| @prisma/client, prisma | 5.22.0 | Apache-2.0 | ORM, migrations, SQLite query engine |
| bcryptjs | 3.0.3 | BSD-3-Clause | Password hashing |
| zod | 4.6.7 | MIT | Request validation |
| clsx | 2.1.1 | MIT | Class-name helper |
| tailwind-merge | 3.7.3 | MIT | Class-name helper |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | MIT | CSS build (development dependency) |
| typescript | 5.9.3 | Apache-2.0 | Type checking (development dependency) |
| vitest | 5.1.2 | MIT | Test runner (development dependency) |
| eslint, eslint-config-next, @eslint/eslintrc | 9.39.5 / 15.5.29 / 3.3.7 | MIT | Linting (development dependency) |
| @types/* | — | MIT | Type definitions (development dependency) |

## Transitive dependencies

A scan of `package-lock.json` (December 2026) found the following license
families among installed packages:

- **Runtime tree:** MIT, ISC, Apache-2.0, BSD-3-Clause, 0BSD, and
  CC-BY-4.0 (`caniuse-lite`, browser-support data used at build time).
- **Optional `sharp` / `@img/*` packages** (installed by Next.js for its image
  optimizer): Apache-2.0, and LGPL-3.0-or-later for the prebuilt `libvips`
  binaries. SplitEasy does not import `next/image` or `sharp`. These packages
  are not redistributed in this repository; if a distribution ever bundles
  `node_modules`, the LGPL notices in `node_modules/@img/*` must be kept.
- **Development-only tree:** additionally BlueOak-1.0.0, MPL-2.0
  (`lightningcss`, `axe-core`), BSD-2-Clause, CC0-1.0 and Python-2.0.

To reproduce the scan after `npm ci`:

```bash
npx --yes license-checker-rseidelsohn --summary   # needs network the first time
```

or inspect `node_modules/<package>/package.json` and its `LICENSE` file.

## Prisma engines

`npm ci` runs Prisma's install step, which places platform-specific query and
schema engine binaries (Apache-2.0) in `node_modules/@prisma/engines` and
caches them in `~/.cache/prisma`. They are not committed.
