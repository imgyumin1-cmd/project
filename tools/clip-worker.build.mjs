// Builds lib/clip-worker.js from tools/clip-worker.src.mjs (see the top of that file). One file, no build step
// for the site itself. Run it where mediabunny and esbuild are installed.
import {createRequire} from 'module';import path from 'path';import fs from 'fs';
const req=createRequire(path.join(process.cwd(),'x.js')),here=path.dirname(new URL(import.meta.url).pathname),root=path.resolve(here,'..');
const {build}=req('esbuild'),dir=path.dirname(req.resolve('mediabunny')).replace(/[\\/]dist[\\/].*$/,''),V=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8')).version;
await build({entryPoints:[path.join(here,'clip-worker.src.mjs')],outfile:path.join(root,'lib/clip-worker.js'),bundle:true,minify:true,format:'iife',target:'es2021',legalComments:'none',
  alias:{mediabunny:path.join(dir,'dist/modules/src/index.js')},
  banner:{js:`/* Built from tools/clip-worker.src.mjs. Contains Mediabunny ${V}, (c) 2026-present Vanilagy and contributors,\n   MPL-2.0 (lib/MEDIABUNNY-LICENSE). Its source: https://github.com/Vanilagy/mediabunny */`}});
console.log('lib/clip-worker.js',fs.statSync(path.join(root,'lib/clip-worker.js')).size,'bytes, mediabunny',V);
