// Runs Code.gs against small in-memory stand-ins for the Apps Script services (Drive, properties, mail...).
//   node tools/apps-script/Code.test.mjs
// Exit code 1 on the first failed check.
import fs from 'fs';
import vm from 'vm';
import assert from 'assert/strict';
import crypto from 'crypto';

const SRC = fs.readFileSync(new URL('./Code.gs', import.meta.url), 'utf8').replace("const FOLDER_ID = '';", "const FOLDER_ID = 'ROOT';");
const GB = 1024 ** 3, DAY = 864e5;

function env({ limit = 15 * GB, used = 1 * GB } = {}) {
  let seq = 0;
  const all = new Map(), props = new Map(), mails = [], removed = [];
  const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  class File {
    constructor(blob, parent) {
      this.id = 'f' + ++seq; this.name = blob.name; this.bytes = blob.bytes; this.parent = parent;
      this.created = this.modified = Date.now(); this.desc = ''; this.trashed = false; all.set(this.id, this);
    }
    getId() { return this.id; } getName() { return this.name; } getSize() { return this.bytes.length; }
    getDateCreated() { return new Date(this.created); }
    getDescription() { return this.desc; } setDescription(d) { this.desc = d; this.modified = Date.now(); return this; }
    setTrashed(t) { this.trashed = t; }
    moveTo(d) { this.parent = d; return this; }
    getBlob() { return { getDataAsString: () => this.bytes.toString('utf8') }; }
    setContent(s) { this.bytes = Buffer.from(s, 'utf8'); this.modified = Date.now(); return this; }
  }
  class Folder {
    constructor(name) { this.id = 'd' + ++seq; this.name = name; this.kids = new Map(); this.access = 'PRIVATE'; }
    live() { return [...all.values()].filter(f => f.parent === this && !f.trashed); }
    getName() { return this.name; } getId() { return this.id; }
    getFolders() { return iter([...this.kids.values()]); }
    getFoldersByName(n) { return iter(this.kids.has(n) ? [this.kids.get(n)] : []); }
    createFolder(n) { const f = new Folder(n); this.kids.set(n, f); return f; }
    createFile(blob, text) { return new File(text === undefined ? blob : { name: blob, bytes: Buffer.from(text, 'utf8') }, this); }
    getFilesByName(n) { return iter(this.live().filter(f => f.name === n)); }
    getFiles() { return iter(this.live()); }
    searchFiles(q) {
      const m = q.match(/^modifiedDate < '([^']+)'$/);
      if (!m) throw new Error('unsupported query ' + q);
      const t = Date.parse(m[1] + 'Z');
      return iter(this.live().filter(f => f.modified < t));
    }
    getSharingAccess() { return this.access; }
    setSharing(a) { this.access = a; }
  }
  const root = new Folder('실기영상');
  const toSigned = buf => Array.from(buf, b => (b > 127 ? b - 256 : b));
  const ctx = {
    console: { error() {}, log() {} },
    JSON, Date, Math, String, Number, Object, Array, RegExp, Error, isFinite,
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return JSON.parse(s); } }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      base64Decode: s => toSigned(Buffer.from(s, 'base64')),
      newBlob: (data, mime, name) => {
        const bytes = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data.map(b => (b + 256) % 256));
        return { bytes, mime, name, getBytes: () => toSigned(bytes) };
      },
      computeDigest: (alg, s) => toSigned(crypto.createHash('sha256').update(s, 'utf8').digest()),
      formatDate: (d, tz, fmt) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, String(v)),
      deleteProperty: k => props.delete(k), getKeys: () => [...props.keys()],
    }) },
    DriveApp: {
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { NONE: 'NONE', VIEW: 'VIEW' },
      getFolderById: id => { assert.equal(id, 'ROOT'); return root; },
      getStorageLimit: () => limit, getStorageUsed: () => used,
    },
    UrlFetchApp: { fetch: (url, o) => {
      assert.equal(o.method, 'delete');
      const id = url.split('/').pop();
      if (!all.has(id)) return { getResponseCode: () => 404 };
      all.delete(id); removed.push(id); return { getResponseCode: () => 204 };
    } },
    ScriptApp: { getOAuthToken: () => 'token', getProjectTriggers: () => [], deleteTrigger() {},
      newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create() {} }) }) }) }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: o => mails.push(o) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    Logger: { log() {} },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;this.api={doPost,doGet,cleanup,setup,scrub};', ctx);
  const post = q => ctx.api.doPost({ postData: { contents: typeof q === 'string' ? q : JSON.stringify(q) } });
  // files(name, inner): what lies in that folder of the store, or in a folder inside it (clips/<event>)
  const files = (n, m) => { let d = root.kids.get(n); if (m) d = d && d.kids.get(m); return d ? [...all.values()].filter(f => f.parent === d && !f.trashed) : []; };
  return { api: ctx.api, post, root, all, props, mails, removed, files };
}

const LJ = '제자리멀리뛰기', MB = '메디신볼 던지기';
const ID = '5fba395a-214d-4bdd-9388-f2c4c0b6ed67', CODE = 'a1b2c3d4e5f60718';
const H = crypto.createHash('sha256').update(CODE).digest('hex');
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]).toString('base64');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(2000, 1)]).toString('base64');
const clip = (o = {}) => ({ action: 'clip', id: ID, h: H, ev: 'lj', mime: 'video/webm', b64: WEBM, agree: true, age14: true, t0: 1, t1: 3, ...o });
const doc = (o = {}) => ({ action: 'fb', id: ID, h: H, ev: 'lj', kind: 'fix', ver: 'x', fps: 30, clip: true, agree: true, age14: true,
  auto: { main: 80, keys: [['도약 순간', 3.3]] }, fix: { keys: { '도약 순간': 3.25 }, val: 255, memo: '착지가 늦어요' }, fr: [[0, null, null]], ...o });
let n = 0;
const check = (name, fn) => { fn(); n++; console.log('ok', name); };

check('doGet says which version runs', () => assert.deepEqual(env().api.doGet(), { ok: true, service: 'clips', v: 5 }));

check('a clip is kept in the folder of its event, with only the code hash', () => {
  const E = env();
  assert.deepEqual(E.post(clip()), { ok: true, id: ID });
  const [f] = E.files('clips', LJ);
  assert.equal(f.name, ID + '.webm');
  assert.equal(JSON.parse(f.desc).h, H);
  assert.ok(!f.desc.includes(CODE));
  assert.deepEqual(E.post(clip()), { ok: true, id: ID, dup: true });
  assert.equal(E.files('clips', LJ).length, 1);
  assert.equal(E.files('clips').length, 0);
});

check('jumps and throws never share a folder, and an event the site no longer has stays in clips/ itself', () => {
  const E = env(), id = n => ID.slice(0, -1) + n;
  [['lj', 1], ['mb', 2], ['lj', 3], ['mb', 4], ['sj', 5]].forEach(([ev, n]) => assert.equal(E.post(clip({ ev, id: id(n) })).ok, true));
  const names = (...d) => E.files(...d).map(f => f.name);
  assert.deepEqual(names('clips', LJ), [id(1) + '.webm', id(3) + '.webm']);
  assert.deepEqual(names('clips', MB), [id(2) + '.webm', id(4) + '.webm']);
  assert.deepEqual(names('clips'), [id(5) + '.webm']);
  assert.deepEqual(E.files('clips', MB).map(f => JSON.parse(f.desc).ev), ['mb', 'mb']);
  assert.deepEqual([...E.root.kids.get('clips').kids.keys()], [LJ, MB]);
});

check('older pages that send no action still store clips', () => {
  const E = env(), q = clip(); delete q.action;
  assert.equal(E.post(q).ok, true);
});

check('mp4 clips are checked by their header too', () => {
  assert.equal(env().post(clip({ mime: 'video/mp4', b64: MP4 })).ok, true);
  assert.deepEqual(env().post(clip({ mime: 'video/mp4', b64: WEBM })), { ok: false, err: 'type' });
  assert.deepEqual(env().post(clip({ b64: Buffer.from('<html>not a video</html>').toString('base64') })), { ok: false, err: 'type' });
});

check('no consent or no 14+ answer: nothing is stored', () => {
  const E = env();
  assert.deepEqual(E.post(clip({ age14: false })), { ok: false, err: 'consent' });
  assert.deepEqual(E.post(doc({ age14: undefined })), { ok: false, err: 'consent' });
  assert.deepEqual(E.post(doc({ agree: false })), { ok: false, err: 'consent' });
  assert.equal(E.all.size, 0);
});

check('bad ids, codes and events are refused', () => {
  const E = env();
  assert.equal(E.post(clip({ id: '../x' })).err, 'id');
  assert.equal(E.post(doc({ h: 'abc' })).err, 'code');
  assert.equal(E.post(doc({ ev: 'xx' })).err, 'ev');
  assert.equal(E.post(doc({ kind: 'other' })).err, 'kind');
  assert.equal(E.post(doc({ fr: 'x' })).err, 'shape');
  assert.equal(E.post({ action: 'nope' }).err, 'action');
  assert.equal(E.post('not json').err, 'error');
});

check('feedback is kept in feedback/ and contact details in the memo are removed', () => {
  const E = env();
  const r = E.post(doc({ fix: { keys: {}, val: null, memo: '연락 010-1234-5678, a.b@ex.com, 인스타 @my_id 착지가 늦어요' } }));
  assert.equal(r.ok, true);
  const [f] = E.files('feedback'), j = JSON.parse(f.bytes.toString('utf8'));
  assert.equal(f.name, ID + '.fix.json');
  assert.equal(j.ref, ID); assert.equal(j.ev, 'lj'); assert.equal(j.fps, 30); assert.deepEqual(j.fr, [[0, null, null]]);
  assert.ok(!/010|@|1234/.test(j.fix.memo), j.fix.memo);
  assert.ok(j.fix.memo.includes('착지가 늦어요'));
  assert.equal(JSON.parse(f.desc).h, H);
});

check('memo scrub keeps ordinary numbers', () => {
  const s = env().api.scrub('기록 255cm, 3.32초에 착지, 각도 45도');
  assert.equal(s, '기록 255cm, 3.32초에 착지, 각도 45도');
});

check('oversized parts are refused', () => {
  const E = env();
  assert.equal(E.post(doc({ auto: { x: 'a'.repeat(6000) } })).err, 'size');
  assert.equal(E.post(doc({ fr: [['a'.repeat(1100000)]] })).err, 'size');
  assert.equal(E.post(clip({ b64: Buffer.alloc(9 * 1024 * 1024).toString('base64') })).err, 'size');
});

check('daily caps stop floods', () => {
  const E = env();
  for (let i = 0; i < 20; i++) assert.equal(E.post({ action: 'ask', msg: '질문 ' + i }).ok, true);
  assert.deepEqual(E.post({ action: 'ask', msg: '하나 더' }), { ok: false, err: 'busy' });
});

check('the Google account never fills up', () => {
  const E = env({ limit: 15 * GB, used: 13.5 * GB });
  assert.deepEqual(E.post(clip()), { ok: false, err: 'full' });
  assert.equal(E.all.size, 0);
  const F = env();
  F.props.set('bytes', String(3 * GB - 100));
  assert.deepEqual(F.post(clip()), { ok: false, err: 'full' });
  assert.deepEqual(F.post(doc({ fr: [] })), { ok: false, err: 'full' });
  F.props.set('bytes', '0');
  assert.equal(F.post(clip()).ok, true);
});

check('delete needs the right code and removes the clip and every feedback file for good', () => {
  const E = env();
  E.post(clip()); E.post(doc()); E.post(doc({ kind: 'auto' })); E.post(doc());
  const other = '11111111-2222-4333-8444-555555555555';
  E.post(doc({ id: other }));
  assert.deepEqual(E.post({ action: 'delete', id: ID, code: 'wrong' }), { ok: false, err: 'notfound' });
  assert.equal(E.all.size, 5);
  assert.deepEqual(E.post({ action: 'delete', id: ID, code: CODE }), { ok: true, n: 4 });
  assert.equal(E.removed.length, 4);
  assert.deepEqual([...E.all.values()].map(f => f.name), [other + '.fix.json']);
  assert.deepEqual(E.post({ action: 'delete', id: ID, code: CODE }), { ok: false, err: 'notfound' });
});

check('questions go to the owner, with a reply address only if it is one', () => {
  const E = env();
  assert.equal(E.post({ action: 'ask', msg: '지워 주세요', reply: 'not an email' }).err, 'reply');
  assert.equal(E.post({ action: 'ask', msg: ' ' }).err, 'msg');
  assert.equal(E.post({ action: 'ask', msg: '번호 ' + ID + ' 코드 ' + CODE + ' 지워 주세요', reply: 'me@example.com' }).ok, true);
  const [m] = E.mails;
  assert.equal(m.to, 'owner@example.com'); assert.equal(m.replyTo, 'me@example.com');
  assert.ok(m.body.includes(ID) && !m.body.includes(CODE));
});

check('clean-up deletes what is a year old, recounts, drops old counters and unshares the folder', () => {
  const E = env();
  E.post(clip()); E.post(doc());
  const old = '22222222-3333-4444-8555-666666666666';
  E.post(doc({ id: old }));
  const f = E.files('feedback').find(x => x.name.startsWith(old));
  f.created = f.modified = Date.now() - 400 * DAY;
  const g = E.files('clips', LJ)[0];
  g.created = Date.now() - 400 * DAY;                  // modified recently: found by the full pass
  E.props.set('n.fb.2020-01-01', '9');
  E.root.access = 'ANYONE_WITH_LINK';
  E.api.cleanup();
  assert.deepEqual(E.files('feedback').map(x => x.name), [ID + '.fix.json']);
  assert.equal(E.files('clips', LJ).length, 0);
  assert.equal(E.props.has('n.fb.2020-01-01'), false);
  assert.equal(+E.props.get('bytes'), E.files('feedback')[0].getSize());
  assert.equal(E.root.access, 'PRIVATE');
});

check('what the owner shares or moves by mistake is put right the same night, and their own files are left alone', () => {
  const E = env(), other = '33333333-4444-4555-8666-777777777777';
  E.post(clip()); E.post(doc({ kind: 'auto' })); E.post(clip({ id: other, ev: 'mb', mime: 'video/mp4', b64: MP4 }));
  const [a] = E.files('clips', LJ), [b] = E.files('clips', MB), j = E.files('feedback')[0], video = (n, dir) => dir.createFile({ name: n, bytes: Buffer.alloc(5000) });
  const open = E.root.createFolder('영상6개'), deep = E.root.kids.get('clips').createFolder('새 폴더');
  const own = [video('IMG_3668.MOV', open), video('IMG_3669.MOV', E.root.kids.get('clips')), video('IMG_3670.MOV', E.root)];
  own.forEach(f => { f.created = f.modified = Date.now() - 400 * DAY; });
  a.moveTo(open); b.moveTo(deep); j.moveTo(E.root);
  open.access = deep.access = 'ANYONE_WITH_LINK';
  E.api.cleanup();
  assert.deepEqual([open.access, deep.access], ['PRIVATE', 'PRIVATE']);
  assert.deepEqual([a, b, j].map(f => f.parent.name), [LJ, MB, 'feedback']);
  assert.deepEqual(own.map(f => [E.all.has(f.id), f.parent.name]), [[true, '영상6개'], [true, 'clips'], [true, '실기영상']]);
  assert.equal(+E.props.get('bytes'), [a, b, j].reduce((s, f) => s + f.getSize(), 0));
});

check('the first look at a new version puts the folders in order at once, later looks change nothing', () => {
  const E = env(), clips = E.root.createFolder('clips'), put = n => { const f = clips.createFile({ name: ID.slice(0, -1) + n + '.mp4', bytes: Buffer.alloc(9) }); f.desc = JSON.stringify({ h: H, ev: 'mb' }); return f; };
  E.props.set('v', '4');
  const a = put(1);
  assert.deepEqual(E.api.doGet(), { ok: true, service: 'clips', v: 5 });
  assert.equal(a.parent.name, MB);
  const b = put(2);
  E.api.doGet();
  assert.equal(b.parent.name, 'clips');                  // left for the night
  const F = env();
  F.root.getFolders = () => { throw new Error('Drive is away'); };
  assert.equal(F.api.doGet().v, 5);                      // still answers
});

check('clips from before there was a folder for each event are sorted by the clean-up, by the event kept with them', () => {
  const E = env(), id = n => ID.slice(0, -1) + n, clips = E.root.createFolder('clips');
  const old = (n, ev) => { const f = clips.createFile({ name: id(n) + '.mp4', bytes: Buffer.alloc(900) }); f.desc = JSON.stringify({ h: H, ev }); return f; };
  const a = old(1, 'lj'), b = old(2, 'mb'), c = old(3, 'lj'), gone = old(4, 'su'), bare = old(5, 'lj'), own = clips.createFile({ name: 'IMG_1.MOV', bytes: Buffer.alloc(9) });
  bare.desc = 'nothing of ours';
  assert.deepEqual(E.post(clip({ id: id(1), mime: 'video/mp4', b64: MP4 })), { ok: true, id: id(1), dup: true });   // sent again before it is sorted
  E.api.cleanup();
  const at = () => [a, b, c, gone, bare, own].map(f => f.parent.name);
  assert.deepEqual(at(), [LJ, MB, LJ, 'clips', 'clips', 'clips']);
  assert.equal(+E.props.get('bytes'), 5 * 900);
  a.moveTo(b.parent);                                    // the owner saw a throw in it: that stays as they sorted it
  E.api.cleanup();
  assert.deepEqual(at(), [MB, MB, LJ, 'clips', 'clips', 'clips']);
  assert.equal(E.root.kids.get('clips').kids.size, 2);
  assert.deepEqual(E.post({ action: 'delete', id: id(1), code: CODE }), { ok: true, n: 1 });
});

check('a visitor can delete a clip that was moved to another folder', () => {
  const E = env();
  E.post(clip()); E.post(doc({ kind: 'auto' }));
  E.files('clips', LJ)[0].moveTo(E.root.createFolder('영상6개').createFolder('안쪽'));
  assert.deepEqual(E.post({ action: 'delete', id: ID, code: CODE }), { ok: true, n: 2 });
  assert.equal(E.all.size, 0);
});

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
check('an analysis is counted by the day, and nothing about it is kept', () => {
  const E = env();
  for (const join of [true, false, true, false, false]) assert.deepEqual(E.post({ action: 'count', join, id: ID, ev: 'lj', memo: '이름' }), { ok: true });
  assert.deepEqual([...E.props], [['n.run.' + today(), '5'], ['n.join.' + today(), '2']]);
  assert.equal(E.all.size, 0);
  E.props.set('n.run.' + today(), '3000');
  assert.deepEqual(E.post({ action: 'count', join: false }), { ok: false, err: 'busy' });
});

check('clean-up writes the days that are over into counts/, and that file is never deleted', () => {
  const E = env(), text = () => E.files('counts')[0].bytes.toString('utf8');
  E.api.cleanup();
  assert.ok(!E.root.kids.has('counts'));               // nothing to write yet
  E.props.set('n.clip.2027-01-02', '1');               // before the count began
  E.props.set('n.run.2027-01-04', '7'); E.props.set('n.join.2027-01-04', '3'); E.props.set('n.clip.2027-01-04', '2'); E.props.set('n.fb.2027-01-04', '3');
  E.props.set('n.run.2027-01-03', '4');
  E.post({ action: 'count', join: true });
  E.api.cleanup();
  assert.equal(text(), '날짜,분석한 횟수,그중 참여,받은 영상\n2027-01-02,,,1\n2027-01-03,4,0,0\n2027-01-04,7,3,2\n');
  assert.deepEqual([...E.props.keys()].filter(k => k.startsWith('n.')), ['n.run.' + today(), 'n.join.' + today()]);
  E.api.cleanup();
  E.props.set('n.run.2027-01-05', '1');
  const f = E.files('counts')[0]; f.created = f.modified = Date.now() - 800 * DAY;
  E.api.cleanup();
  assert.equal(E.files('counts').length, 1);
  assert.equal(text().split('\n').length, 6);
  assert.ok(text().endsWith('2027-01-04,7,3,2\n2027-01-05,1,0,0\n'));
});

check('setup runs on a fresh folder', () => { const E = env(); E.api.setup(); assert.ok(E.root.kids.has('clips') && E.root.kids.has('feedback')); assert.deepEqual([...E.root.kids.get('clips').kids.keys()], [LJ, MB]); });

console.log(`\n${n} checks passed`);
