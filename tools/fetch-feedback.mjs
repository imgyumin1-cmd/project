// Download what visitors sent with "분석이 틀렸나요?" from the Firestore database, one JSON file each.
//   node tools/fetch-feedback.mjs <projectId> <apiKey> [outDir=feedback] [since=YYYY-MM-DD]
// The rules let anyone read this collection: it holds joint numbers and corrections, nothing that
// names a person. Files already downloaded are skipped.
import fs from 'fs';import path from 'path';
const [pid,key,outDir='feedback',since='']=process.argv.slice(2);
if(!pid||!key){console.error('usage: node tools/fetch-feedback.mjs <projectId> <apiKey> [outDir] [since]');process.exit(2)}
fs.mkdirSync(outDir,{recursive:true});
const base=`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(pid)}/databases/(default)/documents/feedback`;
let tok='',n=0,skip=0;
do{
  const r=await fetch(`${base}?pageSize=100&key=${encodeURIComponent(key)}${tok?`&pageToken=${encodeURIComponent(tok)}`:''}`);
  if(!r.ok){console.error('Firestore',r.status,await r.text());process.exit(1)}
  const j=await r.json();
  for(const d of j.documents||[]){
    const f=d.fields||{},id=d.name.split('/').pop(),at=f.at?.timestampValue||d.createTime;
    if(since&&at<since){skip++;continue}
    const file=path.join(outDir,`${at.slice(0,10)}_${id}.json`);if(fs.existsSync(file)){skip++;continue}
    fs.writeFileSync(file,JSON.stringify({id,at,ev:f.ev?.stringValue,ver:f.ver?.stringValue,fps:f.fps?.doubleValue??+f.fps?.integerValue,
      auto:JSON.parse(f.auto?.stringValue||'{}'),fix:JSON.parse(f.fix?.stringValue||'{}'),fr:JSON.parse(f.fr?.stringValue||'[]')}));n++;
  }
  tok=j.nextPageToken||'';
}while(tok);
console.log(`새로 받은 피드백 ${n}개, 건너뜀 ${skip}개 → ${outDir}/`);
