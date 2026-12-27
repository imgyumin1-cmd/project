// The 302 cm athlete in 「내 영상에서 보기」: the same moment of the jump as the remark on the visitor's own clip, in the
// same body, inks and mat as the jump that moves with the scroll (leap.js, athlete.js, jump302.js).
// For the page the athlete is one more clip: clip(D) has the joints of every frame the way the engine reports them, so
// that the camera, the lines and the words are the same code as on the visitor's clip, and show() paints a frame of it.
import { cast } from './leap.js?v=2';
import * as THREE from 'three';
import { poseAt, TOE_OFF, HEEL_DOWN } from './jump302.js?v=1';

const K = 400, BODY = 1.75, FPS = 60, FROM = .5, TO = 2.45;                // a metre in pixels, the body's height (m), the part of the jump (s)
const TILT = .16, COS = Math.cos(TILT), SIN = Math.sin(TILT);               // the camera looks down a little, so that the mat is seen from above
const LAUNCH = 29;                                                          // the way it went off, in degrees, as the page reads it from the clip
const R = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---- the moment of each remark ----
// t: when it stops (s, as in jump302.js), line: the joints the green line runs through, by: a thin line for what it goes
// with, say: what the words next to it say, at: the joint they belong to, to: which way from there (forwards, down).
// The pose at each of them is one the coach calls good: tools/look-check.mjs has the page judge it.
// depth: the moment on the way down where the knees are bent as far as in the clip (85 degrees). A body of one shape for
// everyone sits a little deeper at the very lowest.
export const SHOW = {
  depth: { t: 1.268, line: ['hip', 'kn', 'an'], dot: 'hip', say: '엉덩이가 여기까지', at: 'hip', to: [-1, -.4] },
  chest: { t: 1.268, line: ['hip', 'sh'], say: '상체가 이만큼', at: 'sh', to: [.4, -1] },
  pause: { t: 1.45, line: ['hip', 'kn', 'an'], dot: 'hip', up: 1, say: '멈추지 않고 바로 위로', when: '앉자마자 튀어 올라올 때', at: 'hip', to: [-1, -.6], lead: .7, rate: .4 },
  back: { t: 1.167, line: ['sh', 'el', 'wr'], say: '팔이 여기까지', at: 'wr', to: [-1, -.6] },
  front: { t: 1.567, line: ['sh', 'el', 'wr'], say: '팔이 여기까지', at: 'wr', to: [1, -.6], lead: .5 },
  power: { t: 1.383, line: ['sh', 'el', 'wr'], swing: .1, say: '한순간에 여기까지', at: 'wr', to: [1, .4], lead: .4, rate: .22 },
  beat: { t: TOE_OFF - .14, line: ['sh', 'el', 'wr'], by: ['hip', 'kn', 'an'], say: '다리로 밀 때 팔은 여기', at: 'wr', to: [1, .6], lead: .45, rate: .22 },
  center: { t: 1.533, centre: 1, lead: .5 },
  angle: { t: 1.65, fly: 1, lead: .45 },
  push: { t: 1.56, line: ['sh', 'hip', 'kn', 'an'], say: '한 줄로 쭉', at: 'hip', to: [-1, -.4], lead: .45 },
  legs: { t: HEEL_DOWN - .05, line: ['hip', 'kn', 'an'], say: '무릎이 여기까지', at: 'kn', to: [.3, -1] },
  'legs.late': { t: TOE_OFF + .8 * (HEEL_DOWN - TOE_OFF), line: ['kn', 'an', 'he'], dot: 'he', plumb: 1, say: '발이 벌써 몸 앞에', at: 'he', to: [1, .6] },
  together: { t: 1.85, line: ['sh', 'el', 'wr'], by: ['sh', 'hip', 'kn'], say: '팔도 다리도 같이 접혀요', at: 'wr', to: [1, -.3], lead: .6 },
  'together.armsUp': { t: 2.067, line: ['sh', 'el', 'wr'], say: '팔이 여기까지 내려와요', at: 'wr', to: [-.4, 1], lead: .6 },
  fold: { t: 2.083, line: ['hip', 'sh'], by: ['hip', 'kn'], say: '상체가 여기까지', at: 'sh', to: [-.4, -1] },
  reach: { t: 2.083, line: ['hip', 'kn', 'an', 'he'], dot: 'he', plumb: 1, say: '발이 여기까지', at: 'he', to: [.6, 1] },
  hand: { t: 2.25, on: 1, lead: .4 }};

// ---- the athlete as a clip ----
// The right side is the near one. D: 1 jumps to the right of the picture, -1 to the left (the picture is then mirrored).
const S = { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28, he: 30, to: 32 };
const flat = (a, D) => ({ x: D * a[0] * K, y: -(a[1] * COS - a[2] * SIN) * K, visibility: 1 });
function joints(t, D) {
  const J = poseAt(t), p = [], put = (n, a, x = 0, y = 0) => { p[n] = flat([a[0] + x, a[1] + y, a[2]], D) }, h = J.head, l = Math.hypot(h[0] - J.neck[0], h[1] - J.neck[1]) || 1, u = [(h[0] - J.neck[0]) / l, (h[1] - J.neck[1]) / l];
  for (let n = 0; n < 11; n++) put(n, h, n === 7 || n === 8 ? 0 : u[1] * .09, n === 7 || n === 8 ? 0 : -u[0] * .09);
  [['sh', 11], ['el', 13], ['wr', 15], ['hip', 23], ['kn', 25], ['an', 27], ['he', 29], ['to', 31]].forEach(([s, n]) => { put(n, J['L' + s]);put(n + 1, J['R' + s]) });
  for (const [s, n] of [['L', 17], ['R', 18]]) { const e = J[s + 'el'], w = J[s + 'wr'];for (const m of [n, n + 2, n + 4]) put(m, w, (w[0] - e[0]) * .3, (w[1] - e[1]) * .3) }
  p[33] = flat(J.com, D);return p;                                         // one more than the engine has: the middle of the weight
}
export function clip(D) {
  const n = Math.round((TO - FROM) * FPS) + 1, t = [], fr = [];
  for (let i = 0; i < n; i++) { const q = FROM + i / FPS;t.push(q);fr.push({ t: q, p: joints(q, D) }) }
  const at = q => Math.round((q - FROM) * FPS);
  return { ev: 'lj', D, s: { W: 1, H: 1, n, t, S, side: 'R' }, sc: { bodyPx: BODY * K }, fr, box: { x: -9 * K, y: -9 * K, w: 18 * K, h: 18 * K },
    w: [['앉기', at(1.335)], ['도약', at(TOE_OFF)], ['착지', at(HEEL_DOWN)]], show: (g, z, t, u) => show(g, z, t, D, u) };
}
// The line of one remark (x, with the lines m on the visitor's own clip) on it, in the form the page draws (seePaint).
// centre(X, Y, G, D, B, v): the strip on the floor
export function marks(c, { x, m }, centre) {
  const q = SHOW[`${x.id}.${m.alt}`] || SHOW[x.id];
  const { D, fr, s } = c, B = c.sc.bodyPx, i = clamp(Math.round((q.t - FROM) * FPS), 0, s.n - 1), p = fr[i].p, P = j => [p[S[j]].x, p[S[j]].y], items = [], words = [], me = a => items.push({ k: 'me', p: a }), dot = a => items.push({ k: 'dot', p: a, q: 'me' }), arrow = (a, b) => items.push({ k: 'arr', a, b, q: 'me' });
  const com = t => { const a = flat(poseAt(t).com, D);return [a.x, a.y] }, T = s.t[i];
  if (q.by) items.push({ k: 'by', p: q.by.map(P) });
  if (q.plumb) { const a = com(T);items.push({ k: 'by', p: [a, [a[0], Math.max(P('he')[1], P('to')[1]) + .03 * B]] }) }
  if (q.swing) { const j = joints(T - q.swing, D), a = (f, g) => Math.atan2((g.x - f.x) * D, g.y - f.y), rel = a(j[S.sh], j[S.wr]) - a(j[S.sh], j[S.hip]) + a(p[S.sh], p[S.hip]), o = P('sh'), l = Math.hypot(P('wr')[0] - o[0], P('wr')[1] - o[1]);items.push({ k: 'arc', c: o, a: [o[0] + D * l * Math.sin(rel), o[1] + l * Math.cos(rel)], b: P('wr'), q: 'me' }) }
  if (q.line) me(q.line.map(P));
  if (q.up) { const h = P('hip');arrow([h[0] + D * .06 * B, h[1] - .1 * B], [h[0] + D * .24 * B, h[1] - .38 * B]) }
  if (q.on) { const h = com(T - .1), e = com(T + .05);arrow(h, [e[0] + D * .1 * B, e[1]]);dot(h);words.push({ t: '몸이 발 위로 넘어가요', at: h, to: [-.6 * D, 1], q: 'me' }) }
  if (q.dot) dot(P(q.dot));
  if (q.fly) { const o = com(TOE_OFF), e = [o[0] + D * .78 * B * Math.cos(LAUNCH / R), o[1] - .78 * B * Math.sin(LAUNCH / R)];arrow(o, e);dot(o);words.push({ t: '이 방향으로 떠올라요', at: e, to: [D, -.6], q: 'me' }) }
  if (q.centre) { const a = com(T), f = Math.max(p[31].y, p[32].y), v = Math.atan2(f - a[1], (a[0] - (p[31].x + p[32].x) / 2) * D) * R;items.push({ k: 'ctr', c: centre(a[0], a[1], f, D, B, v) }) }
  if (q.say) words.push({ t: q.say, at: P(q.at), to: [q.to[0] * D, q.to[1]], q: 'me' });
  let a = i;while (a > 0 && T - s.t[a - 1] <= (q.lead || .7)) a--;
  const part = q.line ? q.line.map(j => S[j]) : [33];
  return { id: x.id, i, a, rate: q.rate || .3, when: q.when, stop: null, items, words, lv: 'best', part: r => part.map(j => [r[j].x, r[j].y]) };
}

// ---- the picture ----
let st = null;
function stage() {
  const dot = { uAnchor: { value: new THREE.Vector2() }, uCell: { value: 6 } }, c = cast(dot), gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }), scene = new THREE.Scene();
  gl.setPixelRatio(1);gl.setClearColor(0, 0);scene.add(c.mat, c.shade, c.man);
  return { gl, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 80), dot, body: c.body, man: c.man };
}
// The stretch z of the clip at time t on all of the canvas g, u: its pixels to one CSS pixel. No perspective: a joint is
// painted exactly where clip() says it is.
export function show(g, z, t, D = 1, u = 1) {
  if (!st || st.gl.getContext().isContextLost()) st = stage();
  const { gl, scene, cam, dot, body } = st, W = g.canvas.width, H = g.canvas.height, w = z.w / K, h = z.h / K, x = (D > 0 ? z.x : -z.x - z.w) / K + w / 2, y = -z.y / K - h / 2;
  if (gl.domElement.width !== W || gl.domElement.height !== H) gl.setSize(W, H, false);
  cam.left = -w / 2;cam.right = w / 2;cam.top = h / 2;cam.bottom = -h / 2;cam.updateProjectionMatrix();
  cam.position.set(x, y * COS + 30 * SIN, -y * SIN + 30 * COS);cam.lookAt(x, y * COS, -y * SIN);
  const J = poseAt(t), r = J.root;body.set(J);
  dot.uCell.value = clamp(W / u / w * .0235, 2.6, 7.5) * u;dot.uAnchor.value.set(((r[0] - x) / w + .5) * W, ((r[1] * COS - y) / h + .5) * H);
  gl.render(scene, cam);
  g.save();g.setTransform(D < 0 ? -1 : 1, 0, 0, 1, D < 0 ? W : 0, 0);g.fillStyle = '#0D0E10';g.fillRect(0, 0, W, H);g.drawImage(gl.domElement, 0, 0, W, H);g.restore();
}
// the view is closed: the big picture's memory goes back, the rest stays for the next time
export const rest = () => { if (st) st.gl.setSize(1, 1, false) };
