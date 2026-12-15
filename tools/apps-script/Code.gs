// Receives the short clips the site sends (only with the visitor's consent) and keeps them in one
// Google Drive folder. Deploy: Deploy > New deployment > Web app, Execute as: Me, Who has access:
// Anyone. Put the web app URL in config.js (clipUrl). Run setup() once to start the daily clean-up.
const FOLDER_ID = '';                 // the Drive folder's id (the part after /folders/ in its link)
const MAX_BYTES = 8 * 1024 * 1024;    // one clip, after decoding
const MAX_PER_DAY = 500;              // uploads accepted per day, to stop abuse filling the drive
const KEEP_DAYS = 365;                // clips older than this go to the bin (emptied by Drive after 30 days)

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    return out(q.action === 'delete' ? del(q) : save(q));
  } catch (err) {
    return out({ ok: false, err: String(err) });
  }
}
function doGet() { return out({ ok: true, service: 'clips' }); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function save(q) {
  if (!/^[0-9a-f-]{36}$/.test(q.id || '')) return { ok: false, err: 'id' };
  if (!/^[0-9a-f]{64}$/.test(q.h || '')) return { ok: false, err: 'code' };
  if (['lj', 'sj', 'mb', 'su'].indexOf(q.ev) < 0) return { ok: false, err: 'ev' };
  if (q.agree !== true || q.age14 !== true) return { ok: false, err: 'consent' };
  const mp4 = q.mime === 'video/mp4', name = q.id + (mp4 ? '.mp4' : '.webm');
  const bytes = Utilities.base64Decode(q.b64 || '');
  if (!bytes.length || bytes.length > MAX_BYTES) return { ok: false, err: 'size' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = PropertiesService.getScriptProperties(), k = 'n' + new Date().toISOString().slice(0, 10), n = +(p.getProperty(k) || 0);
    if (n >= MAX_PER_DAY) return { ok: false, err: 'busy' };
    p.setProperty(k, String(n + 1));
  } finally {
    lock.releaseLock();
  }
  const folder = DriveApp.getFolderById(FOLDER_ID);
  if (folder.getFilesByName(name).hasNext()) return { ok: true, id: q.id, dup: true };
  const f = folder.createFile(Utilities.newBlob(bytes, mp4 ? 'video/mp4' : 'video/webm', name));
  const num = x => (typeof x === 'number' && isFinite(x) ? x : null);
  f.setDescription(JSON.stringify({
    h: q.h, ev: q.ev, ver: String(q.ver || '').slice(0, 20), t0: num(q.t0), t1: num(q.t1),
    vw: num(q.vw), vh: num(q.vh), cw: num(q.cw), ch: num(q.ch),
    crop: q.crop && { x: num(q.crop.x), y: num(q.crop.y), w: num(q.crop.w), h: num(q.crop.h) },
    at: new Date().toISOString(),
  }));
  return { ok: true, id: q.id };
}

// The visitor's own deletion: the site keeps a code per clip and only its hash is stored here.
function del(q) {
  const folder = DriveApp.getFolderById(FOLDER_ID), h = sha(String(q.code || ''));
  for (const ext of ['.webm', '.mp4']) {
    const it = folder.getFilesByName(String(q.id) + ext);
    while (it.hasNext()) {
      const f = it.next(), d = JSON.parse(f.getDescription() || '{}');
      if (d.h && d.h === h) { f.setTrashed(true); return { ok: true }; }
    }
  }
  return { ok: false, err: 'notfound' };
}
function sha(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function cleanup() {
  const cut = Date.now() - KEEP_DAYS * 864e5, it = DriveApp.getFolderById(FOLDER_ID).getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getDateCreated().getTime() < cut) f.setTrashed(true); }
}
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('cleanup').timeBased().everyDays(1).atHour(4).create();
  Logger.log('folder: ' + DriveApp.getFolderById(FOLDER_ID).getName());
}
