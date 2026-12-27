// Checks that every name the scripts of the site use exists. A helper that had been taken out while something still
// called it stopped 「고친 장면으로 다시 분석」 half way, from 2026-12-25 to 2026-12-27, and no other check went there.
//   node tools/names-check.mjs         (gets ESLint from npm into a folder outside the repo, once;
//                                       ESLINT=<folder with node_modules/eslint> takes one that is there)
import {createRequire} from 'module';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..')),dir=process.env.ESLINT||path.join(os.tmpdir(),'leap-eslint');
if(!fs.existsSync(path.join(dir,'node_modules/eslint')))execFileSync('npm',['install','--no-audit','--no-fund','--silent','--prefix',dir,'eslint@9','globals@15'],{stdio:'inherit'});
const need=createRequire(path.join(dir,'x.js')),{Linter}=need('eslint'),G=need('globals'),L=new Linter({configType:'flat'});
const FILES=[['index.html',G.browser],['privacy.html',G.browser],['leap.js',G.browser],['model.js',G.browser],['athlete.js',G.browser],['jump302.js',G.browser],['config.js',G.browser],['sw.js',G.serviceworker],['tools/clip-worker.src.mjs',G.worker]];
let bad=0,n=0;
for(const [f,globals] of FILES){
  const t=fs.readFileSync(path.join(root,f),'utf8'),parts=[];
  // the scripts inside a page, each kept on its own lines
  if(f.endsWith('.html'))for(const m of t.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)){if(/json|importmap/.test(m[1]))continue;
    parts.push([/module/.test(m[1])?'module':'script','\n'.repeat(t.slice(0,m.index+m[0].indexOf('>')+1).split('\n').length-1)+m[2]])}
  else parts.push([/^\s*(import|export)\b/m.test(t)?'module':'script',t]);
  for(const [sourceType,code] of parts){n++;
    const out=L.verify(code,[{files:['**/*'],linterOptions:{reportUnusedDisableDirectives:'off'},languageOptions:{ecmaVersion:2024,sourceType,globals},rules:{'no-undef':'error','no-const-assign':'error','no-dupe-keys':'error','no-func-assign':'error','no-class-assign':'error'}}],{filename:'x.js'});
    for(const m of out){bad++;console.log(`  틀림: ${f}:${m.line}: ${m.message}`)}}
}
console.log(`\n요약: 스크립트 ${n}개에서 ${bad}개 문제`);process.exit(bad||!n?1:0);
