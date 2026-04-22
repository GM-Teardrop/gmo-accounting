# Production pipeline — portable Windows distributable

Tracking implementation of the plan in
`C:\Users\Asus\.claude\plans\complete-it-linked-token.md`. Open questions
were answered with the suggested defaults: Windows-only `.bat` wrappers,
zip at the end of the build, browser opens automatically, port 3000.

## Steps
1. [x] `app/next.config.ts` — add `output: "standalone"`.
2. [x] `app/scripts/build-portable.ts` — orchestrator: `next build`, compile
   setup + migrate-app via `tsc -p tsconfig.scripts.json`, copy
   `.next/standalone` + `.next/static` + `public` + Prisma engines +
   `prisma/migrations` + compiled scripts + `prompts` + its deps, write
   3 `.bat` wrappers + README, zip via `Compress-Archive`.
3. [x] `app/tsconfig.scripts.json` — separate tsconfig that compiles only
   the two CLI scripts + their lib deps to CommonJS into `.scripts-build/`.
4. [x] `app/package.json` — `"build:portable": "tsx scripts/build-portable.ts"`.
5. [x] Ran `npm run build:portable` end-to-end (exit 0). 184 MB bundle, 66 MB
   zip. Caught and fixed a real leak: the Next.js standalone trace had
   pulled my dev `config/credentials.enc` into the bundle — script now
   strips `config/` after copy. Also tightened `start.bat` to delay the
   browser-open by ~3s so it doesn't hit a refused connection.
6. [x] `dist/` + `.scripts-build/` added to both `.gitignore`s
   (root .gitignore for `dist/`, `app/.gitignore` for both).
7. [x] PROJECT.md — App Structure (build:portable script + tsconfig.scripts) and changelog.
8. [x] Commit on `dev`.
