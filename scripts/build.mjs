/**
 * Builds the two self-contained pages:
 *   docs/index.html     for GitHub Pages or opening straight from disk
 *   dist/artifact.html  the same app without the document skeleton, for publishing as an artifact
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, write: false, format: 'iife', target: ['es2022', 'safari17'], charset: 'utf8', jsx: 'automatic', jsxImportSource: 'preact', loader: { '.json': 'json' }, legalComments: 'none' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = (await build({ entryPoints: ['src/ui/style.css'], minify: true, write: false, target: ['chrome123', 'safari17.5', 'firefox120'] })).outputFiles[0].text;

const title = 'Mahjong coach', about = 'Learn Chinese national standard mahjong with lessons, fresh drills, bots, hints and feedback on your play.';
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&family=Onest:wght@400..700&display=swap">';
const fit = '<meta name="claude:viewport-fit-sides" content="cover">';
const search = '<meta name="claude:search" content="An app that teaches Chinese mahjong (majiang) under the national standard rules. Lessons and drills lead from the tiles to seven pairs, thirteen orphans, nine gates and thirteen unconnected, with optional scoring. The person plays hands against three bots with hints and a best move, then runs practice sessions that report where they lost ground. Green felt table, six tile themes in different lettering, in Chinese, pinyin or English.">';
const body = `<div id="app"><p style="padding:24px 16px">Loading… 正在载入…</p></div>\n<script>${js}</script>`;
mkdirSync('docs', { recursive: true }); mkdirSync('dist', { recursive: true });
writeFileSync('dist/artifact.html', `<title>${title}</title>\n${search}\n${fit}\n${fonts}\n<style>${css}</style>\n${body}\n`);
writeFileSync('docs/index.html', `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>${title}</title>\n<meta name="description" content="${about}">\n<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230f5a4c'/%3E%3Crect x='9' y='5' width='14' height='20' rx='3' fill='%23fffdf6'/%3E%3Cpath d='M12 11h8v6h-8zM16 8v14' fill='none' stroke='%23c8322b' stroke-width='2'/%3E%3C/svg%3E">\n${fonts}\n<style>${css}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`);
writeFileSync('docs/.nojekyll', '');
console.log(`docs/index.html ${(readFileSync('docs/index.html').length / 1024).toFixed(0)} KB`);
