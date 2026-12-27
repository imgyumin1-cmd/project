// The site's private store, in the owner's own Google Drive. Only what a visitor chooses to send arrives here:
//   feedback/<id>.fix.json, <id>.auto.json   joint numbers, the site's result and the visitor's corrections
//   clips/<event>/<id>.mp4 or .webm            a short clip of the movement, one folder for each event
//   counts/이용 횟수.csv                        from 2027-01-03: how many analyses a day and how many of them take
//                                              part. Bare sums, nothing about anybody, so they are not deleted
// Nothing here is public: the folder and every folder in it stay unshared (clean-up turns link sharing off again
// if it is ever switched on) and the script runs as the owner. Visitors delete what they sent with the code their
// browser keeps (only its hash is stored here). All they sent is deleted for good KEEP_DAYS after it arrived, and
// is put back in its place if the owner moved it (but a clip stays in the event folder the owner chose for it).
// Files of the owner's own are left alone.
// Questions from the privacy page's form are mailed to the owner.
// Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone, then put the web app URL
// in config.js (clipUrl). Run setup() once (it checks the folder and starts the daily clean-up).
// After changing this file: Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.
// Tests: node tools/apps-script/Code.test.mjs
const VERSION = 5;                    // one more with every change that is deployed
const FOLDER_ID = '';                 // the Drive folder's id (the part after /folders/ in its link)
const KEEP_DAYS = 365;                // what visitors sent is deleted this many days after it arrived
const CLIP_MAX = 8 * 1024 * 1024;     // one clip, decoded
const DOC_MAX = 1024 * 1024;          // one feedback file
const PER_DAY = { clip: 150, fb: 400, del: 300, ask: 20, run: 3000, join: 3000 };  // accepted per day, so abuse cannot flood anything
const STORE_MAX = 3 * 1024 * 1024 * 1024;  // stop taking uploads once the folder holds this much...
const FREE_MIN = 2 * 1024 * 1024 * 1024;   // ...or once the Google account has less than this free (Gmail shares it)
const COUNTS = '이용 횟수.csv';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SENT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(mp4|webm|(fix|auto)\.json)$/;  // the names given to what visitors send
const HASH = /^[0-9a-f]{64}$/;
const EVS = ['lj', 'sj', 'mb', 'su'];
const CLIP_DIR = { lj: '제자리멀리뛰기', mb: '메디신볼 던지기' };  // in clips/; a clip of any other event stays in clips/ itself
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,180}\.[A-Za-z]{2,24}$/;

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    const a = q.action || 'clip';
    if (a === 'clip') return out(saveClip(q));
    if (a === 'fb') return out(saveDoc(q));
    if (a === 'delete') return out(del(q));
    if (a === 'ask') return out(ask(q));
    if (a === 'count') return out(count(q));
    return out(no('action'));
  } catch (err) {
    console.error(err);               // the owner sees it under Executions; the visitor gets no details
    return out(no('error'));
  }
}
// Says which version runs. The first look at a new version also runs the clean-up at once, so that folders which the
// version keeps in another way are put in order without pressing anything in the editor.
function doGet() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('v') !== String(VERSION)) {
    p.setProperty('v', String(VERSION));
    try { cleanup(); } catch (err) { console.error(err); }   // the daily one comes anyway
  }
  return out({ ok: true, service: 'clips', v: VERSION });
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function no(err) { return { ok: false, err: err }; }

function saveClip(q) {
  if (!ID.test(q.id || '')) return no('id');
  if (!HASH.test(q.h || '')) return no('code');
  if (EVS.indexOf(q.ev) < 0) return no('ev');
  if (q.agree !== true || q.age14 !== true) return no('consent');
  const mp4 = q.mime === 'video/mp4', name = q.id + (mp4 ? '.mp4' : '.webm');
  const bytes = Utilities.base64Decode(String(q.b64 || ''));
  if (!bytes.length || bytes.length > CLIP_MAX) return no('size');
  if (!(mp4 ? isMp4(bytes) : isWebm(bytes))) return no('type');
  const dir = clipDir(q.ev);
  if ([dir, sub('clips')].some(d => d.getFilesByName(name).hasNext())) return { ok: true, id: q.id, dup: true };
  const g = take('clip', bytes.length);
  if (g) return no(g);
  const f = dir.createFile(Utilities.newBlob(bytes, mp4 ? 'video/mp4' : 'video/webm', name));
  const c = q.crop || {};
  f.setDescription(JSON.stringify({
    h: q.h, ev: q.ev, ver: str(q.ver, 20), t0: num(q.t0), t1: num(q.t1),
    vw: num(q.vw), vh: num(q.vh), cw: num(q.cw), ch: num(q.ch),
    crop: { x: num(c.x), y: num(c.y), w: num(c.w), h: num(c.h) }, at: new Date().toISOString(),
  }));
  return { ok: true, id: q.id };
}

function saveDoc(q) {
  if (!ID.test(q.id || '')) return no('id');
  if (!HASH.test(q.h || '')) return no('code');
  if (EVS.indexOf(q.ev) < 0) return no('ev');
  if (q.kind !== 'fix' && q.kind !== 'auto') return no('kind');
  if (q.agree !== true || q.age14 !== true) return no('consent');
  if (!isObj(q.auto) || !isObj(q.fix) || !Array.isArray(q.fr)) return no('shape');
  const fix = Object.assign({}, q.fix);
  fix.memo = scrub(str(fix.memo, 400));
  if (JSON.stringify(q.auto).length > 5000 || JSON.stringify(fix).length > 3000) return no('size');
  const doc = {
    ev: q.ev, kind: q.kind, ref: q.id, ver: str(q.ver, 20), fps: num(q.fps), clip: q.clip === true,
    at: new Date().toISOString(), auto: q.auto, fix: fix, fr: q.fr,
  };
  const blob = Utilities.newBlob(JSON.stringify(doc), 'application/json', q.id + '.' + q.kind + '.json');
  const size = blob.getBytes().length;
  if (size > DOC_MAX) return no('size');
  const g = take('fb', size);
  if (g) return no(g);
  sub('feedback').createFile(blob).setDescription(JSON.stringify({ h: q.h }));
  return { ok: true, id: q.id };
}

// The visitor's own deletion, with the code their browser kept: every file of that analysis, for good, in
// whichever folder of the store it is.
function del(q) {
  if (!ID.test(q.id || '') || typeof q.code !== 'string' || q.code.length > 100) return no('notfound');
  const g = take('del', 0);
  if (g) return no(g);
  const h = sha(q.code), names = ['.mp4', '.webm', '.fix.json', '.auto.json'].map(x => q.id + x);
  let n = 0;
  within(root()).forEach(dir => names.forEach(name => {
    const it = dir.getFilesByName(name);
    while (it.hasNext()) {
      const f = it.next();
      if (descOf(f).h === h) { purge(f); n++; }
    }
  }));
  return n ? { ok: true, n: n } : no('notfound');
}

// A question from the privacy page, mailed to the owner (their address is never shown on the site).
function ask(q) {
  const msg = scrubCode(str(q.msg, 2000)).trim(), reply = str(q.reply, 200).trim();
  if (msg.length < 2) return no('msg');
  if (reply && !EMAIL.test(reply)) return no('reply');
  const g = take('ask', 0);
  if (g) return no(g);
  if (MailApp.getRemainingDailyQuota() < 1) return no('busy');
  const o = {
    to: Session.getEffectiveUser().getEmail(), name: '실기 코치 문의 양식',
    subject: '[실기 코치] 개인정보 문의',
    body: msg + '\n\n---\n답장 받을 주소: ' + (reply || '(적지 않음)') + '\n받은 시각: ' + new Date().toISOString() +
      '\n개인정보 처리방침 페이지의 문의 양식에서 왔어요. 답변을 마치고 1년 안에 이 메일을 지워 주세요.',
  };
  if (reply) o.replyTo = reply;
  MailApp.sendEmail(o);
  return { ok: true };
}

// One more finished analysis today, and whether it takes part. Nothing else is read from the request and
// nothing else is kept: no id, no event, no time but the day.
function count(q) {
  const g = take('run', 0) || (q.join === true ? take('join', 0) : '');
  return g ? no(g) : { ok: true };
}

// Daily: turn link sharing off again wherever it was switched on by mistake, delete what visitors sent more than
// KEEP_DAYS ago, recount the rest, put it back where it belongs if it was moved to another folder (a visitor's clip
// must not end up in one the owner shares) or lies in clips/ unsorted, and write down and drop old counters.
function cleanup() {
  const t0 = Date.now(), cut = Date.now() - KEEP_DAYS * 864e5;
  const sorted = Object.keys(CLIP_DIR).map(ev => clipDir(ev).getId());
  const dirs = within(root()), astray = [];
  dirs.forEach(dir => { if (dir.getSharingAccess() !== DriveApp.Access.PRIVATE) dir.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); });
  dirs.forEach(dir => {
    const it = dir.searchFiles("modifiedDate < '" + new Date(cut).toISOString().slice(0, 19) + "'");
    while (it.hasNext()) { const f = it.next(); if (SENT.test(f.getName())) purge(f); }
  });
  let bytes = 0, done = true;
  dirs.forEach(dir => {
    const it = dir.getFiles();
    while (done && it.hasNext()) {
      if (Date.now() - t0 > 240000) { done = false; break; }
      const f = it.next(), name = f.getName();
      if (!SENT.test(name)) continue;
      if (f.getDateCreated().getTime() < cut) { purge(f); continue; }
      bytes += f.getSize();
      const clip = !/json$/.test(name);
      if (clip && sorted.indexOf(dir.getId()) >= 0) continue;
      const home = clip ? clipDir(descOf(f).ev) : sub('feedback');
      if (dir.getId() !== home.getId()) astray.push([f, home]);
    }
  });
  astray.forEach(([f, home]) => f.moveTo(home));
  const p = PropertiesService.getScriptProperties(), today = day();
  if (done) p.setProperty('bytes', String(bytes));
  keepCounts(p, today);
  p.getKeys().forEach(k => { if (k.indexOf('n.') === 0 && k.slice(-10) !== today) p.deleteProperty(k); });
}

// The days that are over, one line each: analyses, those that took part, clips that arrived. An empty cell was
// not counted (before 2027-01-03, or a clip that came a day late when nobody analysed anything).
function keepCounts(p, today) {
  const days = {};
  p.getKeys().forEach(k => {
    const m = /^n\.(run|join|clip)\.(\d{4}-\d\d-\d\d)$/.exec(k);
    if (m && m[2] !== today) (days[m[2]] = days[m[2]] || {})[m[1]] = p.getProperty(k);
  });
  if (!Object.keys(days).length) return;
  const dir = sub('counts'), it = dir.getFilesByName(COUNTS), f = it.hasNext() ? it.next() : null;
  const rows = f ? f.getBlob().getDataAsString('UTF-8').split('\n').slice(1).filter(r => r && !days[r.slice(0, 10)]) : [];
  Object.keys(days).forEach(d => {
    const c = days[d];
    rows.push([d, c.run || '', c.join || (c.run ? 0 : ''), c.clip || 0].join(','));
  });
  const text = '날짜,분석한 횟수,그중 참여,받은 영상\n' + rows.sort().join('\n') + '\n';
  if (f) f.setContent(text);
  else dir.createFile(COUNTS, text, 'text/csv');
}

function setup() {
  if (!FOLDER_ID) throw new Error('FOLDER_ID에 폴더 ID를 먼저 넣어 주세요.');
  const f = root();
  Object.keys(CLIP_DIR).forEach(clipDir); sub('feedback');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('cleanup').timeBased().everyDays(1).atHour(4).create();
  cleanup();
  Logger.log('폴더: ' + f.getName() + ' (공유: ' + (f.getSharingAccess() === DriveApp.Access.PRIVATE ? '제한됨, 정상' : '켜져 있음! 공유를 「제한됨」으로 바꿔 주세요') + ')');
  Logger.log('문의 양식이 보내지는 메일: ' + Session.getEffectiveUser().getEmail());
}

// ---- helpers ----
const DIRS = {};
function root() { return DIRS[''] || (DIRS[''] = DriveApp.getFolderById(FOLDER_ID)); }
function sub(name, dir) {
  const r = dir || root(), key = r.getId() + '/' + name;
  if (DIRS[key]) return DIRS[key];
  const it = r.getFoldersByName(name);
  return (DIRS[key] = it.hasNext() ? it.next() : r.createFolder(name));
}
function clipDir(ev) { return CLIP_DIR[ev] ? sub(CLIP_DIR[ev], sub('clips')) : sub('clips'); }
// a folder and every folder in it
function within(dir) {
  const r = [dir], it = dir.getFolders();
  while (it.hasNext()) r.push(...within(it.next()));
  return r;
}
// one more of this kind today, and room for its bytes, or the reason why not
function take(kind, bytes) {
  if (bytes && lowSpace(bytes)) return 'full';
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = PropertiesService.getScriptProperties(), k = 'n.' + kind + '.' + day(), n = +(p.getProperty(k) || 0);
    if (n >= PER_DAY[kind]) return 'busy';
    const used = +(p.getProperty('bytes') || 0);
    if (bytes && used + bytes > STORE_MAX) return 'full';
    p.setProperty(k, String(n + 1));
    if (bytes) p.setProperty('bytes', String(used + bytes));
    return '';
  } finally {
    lock.releaseLock();
  }
}
function lowSpace(bytes) {
  const lim = DriveApp.getStorageLimit(), used = DriveApp.getStorageUsed();
  return lim > 0 && lim - used - bytes < FREE_MIN;
}
// for good, not via the bin (falls back to the bin, which Drive empties after 30 days)
function purge(f) {
  try {
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + f.getId(),
      { method: 'delete', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (r.getResponseCode() < 300) return;
  } catch (e) {
    console.error(e);
  }
  f.setTrashed(true);
}
function descOf(f) { try { return JSON.parse(f.getDescription() || '{}') || {}; } catch (e) { return {}; } }
// contact details typed into a memo are removed before anything is stored
function scrub(s) {
  return String(s)
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[지움]')
    .replace(/\d{6}\s*-?\s*[1-8]\d{6}/g, '[지움]')
    .replace(/(\+?82[\s.-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/g, '[지움]')
    .replace(/\b0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}\b/g, '[지움]')
    .replace(/@[A-Za-z0-9_.]{2,}/g, '[지움]');
}
// a delete code pasted into a question is not needed there (it would let anyone reading the mail delete)
function scrubCode(s) { return String(s).replace(/\b[0-9a-f]{16,64}\b/gi, '[코드 지움]'); }
const u8 = (b, i) => (b[i] + 256) % 256;
function isWebm(b) { return b.length > 4 && u8(b, 0) === 0x1a && u8(b, 1) === 0x45 && u8(b, 2) === 0xdf && u8(b, 3) === 0xa3; }
function isMp4(b) { return b.length > 12 && String.fromCharCode(u8(b, 4), u8(b, 5), u8(b, 6), u8(b, 7)) === 'ftyp'; }
function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
function str(x, n) { return typeof x === 'string' ? x.slice(0, n) : ''; }
function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
function day() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'); }
function sha(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}
