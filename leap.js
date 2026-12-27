// The 302 cm jump that you move by scrolling: the page is the film's timeline.
// Scroll down = the athlete crouches, pushes, flies and lands; drag sideways = walk round the athlete.
// Printed like the LEAP poster: chalk dots on black, the blue of a real jump mat, lime only for what is measured
// (the tape to the heel, the centre of the body). Everything moves with the scroll, nothing runs by itself.
import * as THREE from 'three';
import { makeAthlete, TUBE, SOCK } from './athlete.js?v=1';
import { JUMP, poseAt, TOE_OFF, HEEL_DOWN, CM, END } from './jump302.js?v=1';

const INK = { chalk: '#F4F5F7', paper: '#0D0E10', blue: '#2E6DB4', lime: '#C8F03C' };
// where on the way down each word of the sentence stands, and the moment of the jump it stands for (s)
export const BEATS = [
  { p: .235, t: 1.335 },    // sat down, arms back
  { p: .375, t: 1.548 },    // toes still on the floor, one straight line
  { p: .505, t: 1.775 },    // heels at the seat
  { p: .635, t: 1.935 },    // chest to the thighs
  { p: .765, t: 2.068 },    // heels thrown forward
  { p: .94, t: 2.46 }];     // landed, the tape is read
const HOLD = .030;          // the film almost stands still this far to both sides of a beat
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (x, a, b) => { const u = clamp((x - a) / (b - a));return u * u * (3 - 2 * u) };

// place in the scroll -> moment of the jump: a rising curve that never runs back (Fritsch and Carlson, 1980)
export const timeOf = (() => {
  const k = [[0, 0], [.05, .16], [.15, .88]];
  BEATS.forEach((b, i) => { const d = i === 5 ? .10 : .008;k.push([b.p - HOLD, b.t - d], [b.p + HOLD, b.t + (i === 5 ? .03 : .008)]) });
  k.push([1, END]);
  const n = k.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i] || 1));
  return p => {
    p = clamp(p);let i = 0;while (i < n - 2 && k[i + 1][0] < p) i++;
    const h = k[i + 1][0] - k[i][0], u = (p - k[i][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * k[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
})();
const beatOf = p => { let b = -1;BEATS.forEach((x, i) => { const from = i ? (BEATS[i - 1].p + x.p) / 2 : .13;if (p >= from) b = i });return b };

/* ---- inks ---- */
const DOTS = `
uniform vec2 uAnchor;uniform float uCell;
float dots(){vec2 p=(gl_FragCoord.xy-uAnchor)/uCell;p=mat2(.7071,-.7071,.7071,.7071)*p;return .5+.25*(cos(6.28318*p.x)+cos(6.28318*p.y));}
float print(float tone){float s=dots(),a=fwidth(s)*.75+.001;return smoothstep(s-a,s+a,tone*1.06-.03);}`;
const bodyVS = `attribute float tube;attribute vec3 ring;varying vec3 vN,vW,vR;varying float vT;
void main(){vec4 w=modelMatrix*vec4(position,1.);vN=mat3(modelMatrix)*normal;vW=w.xyz;vR=ring;vT=tube;gl_Position=projectionMatrix*viewMatrix*w;}`;
const bodyFS = `precision highp float;
uniform vec3 uKey,uRim,uChalk,uPaper,uLime;uniform float uGhost,uSheet;varying vec3 vN,vW,vR;varying float vT;${DOTS}
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float k=floor(vT+.5),b=.86;vec3 ink=uChalk;
  if(k==${TUBE.shirt}.)b=.40;
  else if(k==${TUBE.hips}.||k==${TUBE.hole}.)b=1.18;
  else if(k==${TUBE.head}.){float hair=.03+.035*vR.y-.035*max(0.,-vR.y);if(vR.x>hair)b=.16;}
  else if(k==${TUBE.leg}.&&vR.x>${SOCK.toFixed(3)})b=1.18;
  else if(k==${TUBE.shoe}.){b=vR.z<-.35?1.05:1.15;if(vR.z>=-.35)ink=uLime;}
  float l=dot(N,uKey),tone=b*(.16+.90*smoothstep(-.35,.85,l));
  float edge=pow(1.-max(dot(N,V),0.),2.2),rim=edge*smoothstep(-.25,.5,dot(N,uRim));
  tone=max(tone,rim*1.05);
  if(uGhost>0.){tone=(tone*.42+edge*.30)*uGhost;float d=print(tone),a=mix(uSheet*uGhost,1.,d);if(a<.02)discard;gl_FragColor=vec4(mix(uPaper,ink,d/max(a,.001))*1.,a);}
  else gl_FragColor=vec4(mix(uPaper,ink,print(tone)),1.);
  #include <colorspace_fragment>
}`;
const flatVS = `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
// where a point lies on the mat, in metres: how far past the start line, how far to the side. uGo: the middle of the
// start line on the floor (x, z) and the way of the jump; uMat: from where to where the mat reaches, along and across
const LIE = `uniform vec4 uMat,uGo;vec2 lie(vec3 w){vec2 m=w.xz-uGo.xy;return vec2(dot(m,uGo.zw),dot(m,vec2(-uGo.w,uGo.z)));}`;
// the mat: blue ink, white border and start line
const matFS = `precision highp float;varying vec3 vW;uniform vec3 uBlue,uChalk,uPaper;${LIE}
float bar(float x,float c,float w){float d=abs(x-c)-w*.5,a=fwidth(x)*.75+1e-5;return 1.-smoothstep(-a,a,d);}
void main(){
  vec3 c=uBlue;
  if(vW.y<-.002)c=mix(uPaper,uBlue,.42);
  else{
    vec2 m=lie(vW);float x=min(m.x-uMat.x,uMat.y-m.x),z=min(m.y-uMat.z,uMat.w-m.y);
    float line=max(max(bar(x,.075,.035)*step(.05,z),bar(z,.075,.035)*step(.05,x)),bar(m.x,-.02,.04)*step(.075,z));
    c=mix(c,uChalk,line);
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;
// the shadow: the same body pressed flat on the mat, printed in black dots
const shadeVS = `uniform vec3 uSun;varying vec3 vW;void main(){vec3 p=(modelMatrix*vec4(position,1.)).xyz;p-=uSun*(p.y/uSun.y);p.y=.002;vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const shadeFS = `precision highp float;varying vec3 vW;uniform vec3 uPaper;${LIE}${DOTS}
void main(){vec2 m=lie(vW);if(m.x<uMat.x||m.x>uMat.y||m.y<uMat.z||m.y>uMat.w)discard;float d=print(.60);if(d<.5)discard;gl_FragColor=vec4(uPaper,1.);
  #include <colorspace_fragment>
}`;
const tapeFS = `precision highp float;varying vec2 vU;uniform sampler2D uTex;uniform float uEnd,uWay;
void main(){if((uWay>0.?vU.x:1.-vU.x)>uEnd)discard;gl_FragColor=texture2D(uTex,vec2(vU.x,vU.y));
  #include <colorspace_fragment>
}`;

// The athlete, the shadow and the mat in these inks. dot: the size of the dots and the point they are counted from.
// (Also the 3D of the results, index.html, and the 302 cm athlete of 「내 영상에서 보기」, model.js)
export function cast(dot) {
  const C = Object.fromEntries(Object.entries(INK).map(([k, v]) => [k, new THREE.Color(v)])), MAT = new THREE.Vector4(), GO = new THREE.Vector4(), THICK = .085, on = { uMat: { value: MAT }, uGo: { value: GO } };
  const body = makeAthlete(THREE), key = new THREE.Vector3(), rim = new THREE.Vector3();
  const inkOf = ghost => new THREE.ShaderMaterial({ vertexShader: bodyVS, fragmentShader: bodyFS, uniforms: { ...dot, uKey: { value: key }, uRim: { value: rim }, uChalk: { value: C.chalk }, uPaper: { value: C.paper }, uLime: { value: ghost ? C.chalk : C.lime }, uGhost: { value: ghost }, uSheet: { value: .72 } }, transparent: true });
  const man = new THREE.Mesh(body.geometry, inkOf(0));man.frustumCulled = false;man.renderOrder = 5;
  const shade = new THREE.Mesh(body.geometry, new THREE.ShaderMaterial({ vertexShader: shadeVS, fragmentShader: shadeFS, uniforms: { ...dot, ...on, uSun: { value: new THREE.Vector3(.10, 1, .16) }, uPaper: { value: C.paper } }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  shade.frustumCulled = false;shade.renderOrder = 2;
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1, THICK, 1), new THREE.ShaderMaterial({ vertexShader: flatVS, fragmentShader: matFS, uniforms: { ...on, uBlue: { value: C.blue }, uChalk: { value: C.chalk }, uPaper: { value: C.paper } } }));
  // lays the mat down: the start line at (x, z), the jump goes the way (dx, dz). The light comes from the front of the jump
  const lay = ({ x = 0, z = 0, dx = 1, dz = 0, from = -.95, to = 3.95, half = .62 } = {}) => {
    MAT.set(from, to, -half, half);GO.set(x, z, dx, dz);mat.scale.set(to - from, 1, 2 * half);mat.position.set(x + dx * (from + to) / 2, -THICK / 2, z + dz * (from + to) / 2);mat.rotation.y = Math.atan2(-dz, dx);
    const f = dx < 0 ? -1 : 1;key.set(.38 * f, .80, .52).normalize();rim.set(-.55 * f, .55, -.62).normalize() };
  lay();
  // a pose it left behind on the way: a copy of the body as it stands now
  const ghost = () => {
    const g = new THREE.BufferGeometry(), G = body.geometry;for (const a of ['position', 'normal']) g.setAttribute(a, G.attributes[a].clone());for (const a of ['tube', 'ring']) g.setAttribute(a, G.attributes[a]);
    g.setIndex(G.index);const m = new THREE.Mesh(g, inkOf(1));m.frustumCulled = false;m.renderOrder = 3;m.visible = false;
    m.take = () => { for (const a of ['position', 'normal']) { g.attributes[a].array.set(G.attributes[a].array);g.attributes[a].needsUpdate = true } };return m };
  // a ball in the ink of the shoes, with its shadow
  const ball = r => {
    const g = new THREE.SphereGeometry(r, 36, 24), n = g.attributes.position.count, o = new THREE.Group();g.setAttribute('tube', new THREE.BufferAttribute(new Float32Array(n).fill(TUBE.shoe), 1));g.setAttribute('ring', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    for (const [m, k] of [[man.material, 5.5], [shade.material, 2]]) { const b = new THREE.Mesh(g, m);b.frustumCulled = false;b.renderOrder = k;o.add(b) }
    return o };
  return { C, MAT, THICK, body, man, shade, mat, lay, ghost, ball };
}

// The measuring tape on the side of the mat, 0 at the start line, printed centimetre by centimetre, and its end: a line
// across the mat, where the heel is. way: 1 if the jump goes to the right of the picture, -1 to the left. TL: its length (m)
export function tape({ C, THICK }, aniso, TL = 3.2) {
  const tc = document.createElement('canvas');tc.width = TL * 1280;tc.height = 108;let way = 1;
  const print = (d = way) => { way = d;const g = tc.getContext('2d'), u = tc.width / (TL * 100), at = i => d > 0 ? i * u : tc.width - i * u;g.fillStyle = INK.lime;g.fillRect(0, 0, tc.width, 108);g.fillStyle = INK.paper;
    for (let i = 0; i <= TL * 100; i++) { const h = i % 10 === 0 ? 108 : i % 5 === 0 ? 36 : 22;g.fillRect(at(i) - (i % 10 === 0 ? 2 : 1), 0, i % 10 === 0 ? 4 : 2, h) }
    g.font = '800 58px "Pretendard Variable",Pretendard,sans-serif';g.textAlign = d > 0 ? 'right' : 'left';g.textBaseline = 'alphabetic';
    for (let i = 10; i <= TL * 100; i += 10) g.fillText(String(i), at(i) - d * 10, 92);
    tex.needsUpdate = true;U.uWay.value = d };
  const tex = new THREE.CanvasTexture(tc);tex.colorSpace = THREE.SRGBColorSpace;tex.anisotropy = Math.min(8, aniso);
  const U = { uTex: { value: tex }, uEnd: { value: 0 }, uWay: { value: 1 } }, over = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(TL, THICK), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: tapeFS, uniforms: U, ...over }));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(.020, .76).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.lime, ...over }));strip.renderOrder = mark.renderOrder = 4;
  // pulled out to l metres. x: the start line, z: the near edge of the mat, one: a metre of the tape in metres of the picture
  const pull = (l, x = 0, z = .62, one = 1) => { U.uEnd.value = l / TL;strip.visible = mark.visible = l > .004;strip.scale.x = one;strip.position.set(x + way * TL * one / 2, -THICK / 2, z + .002);mark.position.set(x + way * l * one, .003, z - .38) };
  print();pull(0);return { strip, mark, print, pull, TL };
}

// The way of a point of the body, as a dashed throw like the one in the logo: n dashes along pts (or one every .137 m).
// at: where among pts each of them lies. far: how far away the athlete is (a uniform); what comes much closer to the camera shrinks away
export function dashes(C, pts, n, far) {
  const L = [0];for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(...pts[i].map((q, c) => q - pts[i - 1][c])));
  const all = L[L.length - 1], at = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), I = new THREE.Vector3(1, 1, 1);n = n || Math.max(1, Math.min(80, Math.round(all / .137)));
  const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.0085, .055, 3, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.chalk, transparent: true, depthTest: false }), n);
  for (let k = 0; k < n; k++) { const s = (k + .5) / n * all;let i = 0;while (i < pts.length - 2 && L[i + 1] < s) i++;const u = (s - L[i]) / (L[i + 1] - L[i] || 1), a = pts[i], b = pts[i + 1];
    Q.setFromUnitVectors(X, V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());M.compose(V.set(...a.map((q, c) => mix(q, b[c], u))), Q, I);mesh.setMatrixAt(k, M);at.push(i + u) }
  if (far) mesh.material.onBeforeCompile = s => { s.uniforms.uFar = far;s.vertexShader = 'uniform float uFar;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=smoothstep(.5,.75,-(modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).z/uFar);') };
  mesh.frustumCulled = false;mesh.renderOrder = 6;return { mesh, at };
}
// the point itself, now: lime with a dark rim, always in front
export function bead(C) {
  const g = new THREE.Group();for (const [r, c, o] of [[.052, C.paper, 7], [.038, C.lime, 8]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true }));m.renderOrder = o;g.add(m) }
  return g;
}

export function start(sec, { busy = () => false } = {}) {
  const $ = q => sec.querySelector(q), cv = $('canvas'), stage = $('.jump-st'), words = [...sec.querySelectorAll('.jump-w b')], caps = [...sec.querySelectorAll('.jump-c li')];
  const steps = [...sec.querySelectorAll('.jump-b button')], head = $('.jump-h'), num = $('.jump-n');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), flat = matchMedia('(min-width:540px) and (min-aspect-ratio:1/1)');
  const gl = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' });
  gl.setClearColor(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60);
  const dot = { uAnchor: { value: new THREE.Vector2() }, uCell: { value: 6 } };
  const set = cast(dot), { C, MAT, THICK, body, man, shade, mat } = set;scene.add(man, shade, mat);
  man.onBeforeRender = () => gl.clearDepth();                            // always in front of the poses it left behind

  // the poses it leaves behind on the way
  const ghosts = BEATS.slice(0, 5).map(b => { body.set(poseAt(b.t));const m = set.ghost();scene.add(m);return m });
  const roll = tape(set, gl.capabilities.getMaxAnisotropy());scene.add(roll.strip, roll.mark);
  // the way of the body's centre
  const path = [];for (let i = 0; i <= 60; i++) path.push(poseAt(mix(TOE_OFF, HEEL_DOWN, i / 60)).com);
  const { mesh: dash, at: dashAt } = dashes(C, path, 24), dashT = dashAt.map(i => mix(TOE_OFF, HEEL_DOWN, i / 60)), ball = bead(C);scene.add(dash, ball);

  /* where the picture's middle should be at every moment: half-way between the outermost joints, evened out */
  const mid = (() => {
    const n = 101, v = [];
    for (let i = 0; i < n; i++) { const J = poseAt(i / (n - 1) * END);let a = 9, b = -9;for (const k in J) if (J[k].length && k !== 'sole') { a = Math.min(a, J[k][0]);b = Math.max(b, J[k][0]) } v.push((a + b) / 2) }
    const s = v.map((_, i) => { let q = 0, w = 0;for (let j = -9; j <= 9; j++) { const e = Math.exp(-j * j / 24);q += e * v[clamp(i + j, 0, n - 1)];w += e } return q / w });
    return t => { const f = clamp(t / END) * (n - 1), i = Math.min(n - 2, f | 0);return mix(s[i], s[i + 1], f - i) };
  })();

  let W = 1, H = 1, dpr = 1, p = -1, goal = 0, turn = 0, turnV = 0, grab = null, seen = false, raf = 0, last = 0, dirty = true, beat = -2, shown = '', wide = [], strip = [], foot = [0, 0], parked = false, later = 0;
  const v3 = new THREE.Vector3();
  function size() {
    if (!stage.clientWidth) return;                              // hidden while a result is on show
    W = stage.clientWidth;H = stage.clientHeight;dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5e6 / (W * H)));dirty = true;
    if (!parked) { gl.setPixelRatio(dpr);gl.setSize(W, H, false) }
    // how much of the picture the words at the bottom take: under the five steps, and under the landing with its button
    const row = steps[0].parentElement.offsetHeight + 20, tall = caps.map(c => c.offsetHeight);
    foot = flat.matches ? [Math.max(row, ...tall) + 14, Math.max(row, tall[5]) + 14] : [row + Math.max(...tall.slice(0, 5)), row + tall[5]];
    // the banner: how wide each word is and where its middle lies; two words are never in the picture's middle together
    wide = words.map(w => w.offsetWidth);strip = [];
    wide.forEach((w, i) => strip.push(i ? strip[i - 1] + W / 2 + Math.max(w, wide[i - 1]) / 2 + 10 : 0));
  }
  const progress = () => { const r = sec.getBoundingClientRect();return clamp(-r.top / Math.max(1, r.height - H)) };

  function camera(t, q) {
    const wide = flat.matches, top = 76;                       // the menu bar covers the first 70 px
    const intro = 1 - smooth(q, .015, .16), out = smooth(q, .815, .93);
    // how far down the floor lies, and how many pixels a metre takes
    // (the tape and its number must still fit between the floor and the words)
    const room = f => (H - f - num.offsetHeight - 18) / H - THICK * 1.25 * (wide ? H / 2.6 : W / 2.1) / H;
    let floor = Math.min(wide ? .765 : mix(.69, .735, intro), room(foot[0])), s = wide ? Math.min(W / 4.9, (H * floor - top) / 1.96) : Math.min(W / 2.1, (H * floor - top) / mix(1.98, 2.35, intro));
    let yaw = .55 * intro, lift = .20 + .02 * intro, x = mid(t);
    if (wide) { const vw = W / s, a = MAT.x + vw / 2 + .05, b = MAT.y - vw / 2 - .05;x = a < b ? clamp(x, a, b) : 1.5;x = mix(x, mid(t) - .62, intro);yaw = .62 * intro }
    if (!wide) { yaw = mix(yaw, .16, out);lift = mix(lift, .24, out);x = mix(x, 1.62, out);s = mix(s, Math.min(W / 4.62, (H * .62 - top) / 1.5), out);floor = mix(floor, Math.min(.62, room(foot[1])), out) }
    yaw += turn;
    const fov = cam.fov * Math.PI / 180, d = H / (2 * Math.tan(fov / 2)) / s;
    cam.aspect = W / H;
    cam.position.set(x + Math.sin(yaw) * Math.cos(lift) * d, Math.sin(lift) * d, Math.cos(yaw) * Math.cos(lift) * d);cam.lookAt(x, 0, 0);
    // the point on the floor below the athlete sits at (cx, floor) of the stage
    const cx = wide ? .5 : mix(.5, .60, intro) - .0 * out;
    cam.setViewOffset(W, H, (.5 - cx) * W, (.5 - floor) * H, W, H);cam.updateMatrixWorld();
    return s;
  }

  function draw(q) {
    const t = timeOf(q), J = poseAt(t), s = camera(t, q);
    body.set(J);
    dot.uCell.value = clamp(s * .0235, 2.6, 7.5) * dpr;
    v3.set(J.root[0], J.root[1], 0).project(cam);dot.uAnchor.value.set((v3.x * .5 + .5) * W * dpr, (v3.y * .5 + .5) * H * dpr);
    const heel = clamp((J.Rhe[0]) / 3.02) * 3.02, cm = t >= HEEL_DOWN ? CM : Math.round(Math.max(0, J.Rhe[0]) * 100);
    roll.pull(heel);
    ghosts.forEach((g, i) => { const k = smooth(t, BEATS[i].t + .05, BEATS[i].t + .16);g.visible = k > .02;g.material.uniforms.uGhost.value = k });
    let n = 0;while (n < 24 && dashT[n] < t) n++;dash.count = n;
    ball.position.set(...J.com);
    gl.render(scene, cam);

    // the words: one long banner that runs past behind the athlete and stops at every beat
    let at = strip[0] - W;
    BEATS.forEach((b, i) => { const from = i ? BEATS[i - 1].p + HOLD : .125, to = b.p - HOLD, x0 = i ? strip[i - 1] : strip[0] - W;if (q > from) at = mix(x0, strip[i], smooth(q, from, to)) });
    if (still.matches) at = strip[Math.max(0, beatOf(q))];
    words.forEach((w, i) => {
      const x = strip[i] - at, off = Math.abs(x) > (W + wide[i]) / 2 || (still.matches && beatOf(q) !== i);
      w.style.visibility = off ? 'hidden' : 'visible';if (!off) w.style.transform = `translate3d(${(x + (W - wide[i]) / 2).toFixed(1)}px,0,0)`;
    });
    const o = 1 - (flat.matches ? smooth(q, .02, .06) : smooth(q, .045, .11));head.style.opacity = o;head.style.visibility = o < .01 ? 'hidden' : '';
    const nb = beatOf(q);
    if (nb !== beat) { beat = nb;caps.forEach((c, i) => c.classList.toggle('on', i === nb));steps.forEach((c, i) => { c.classList.toggle('past', i < nb);c.classList.toggle('on', i === nb);if (i === nb) c.setAttribute('aria-current', 'step');else c.removeAttribute('aria-current') });sec.classList.toggle('go', nb >= 0) }
    // the running number hangs on the end of the tape
    const on = heel > .02;num.style.visibility = on ? 'visible' : 'hidden';
    if (on) { v3.set(heel, -THICK, MAT.w).project(cam);num.style.transform = `translate3d(${((v3.x * .5 + .5) * W).toFixed(1)}px,${((.5 - v3.y * .5) * H).toFixed(1)}px,0) translate(-50%,0)`;const z = cm + 'cm';if (z !== shown) { shown = z;num.textContent = z } }
  }

  function tick(now) {
    raf = 0;if (!seen) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016);last = now;
    if (busy()) { raf = requestAnimationFrame(tick);return }             // the analysis needs the phone for itself
    goal = progress();
    if (still.matches) { const b = beatOf(goal);goal = b < 0 ? 0 : BEATS[b].p }              // asked for less movement: six still pictures
    const q = still.matches || p < 0 ? goal : Math.abs(goal - p) < .0002 ? goal : p + (goal - p) * (1 - Math.exp(-dt * 13));
    if (!grab && turn) { turn *= Math.exp(-dt * (Math.abs(goal - p) > .0004 ? 5 : .0));if (Math.abs(turn) < .002) turn = 0 }
    if (q !== p || dirty || turn !== turnV) { p = q;turnV = turn;dirty = false;draw(q) }
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (seen && !raf) { last = performance.now();raf = requestAnimationFrame(tick) } };
  // out of sight, the memory of the picture goes back to the phone: the analysis needs it more
  const park = () => { parked = true;gl.setPixelRatio(1);gl.setSize(1, 1, false) };
  new IntersectionObserver(es => {
    seen = es[es.length - 1].isIntersecting;clearTimeout(later);
    if (!seen) later = setTimeout(park, 1500);else if (parked) { parked = false;size() }
    wake();
  }, { rootMargin: '10% 0px' }).observe(sec);
  new ResizeObserver(() => { size();wake() }).observe(stage);

  // the page's font comes in pieces: when one arrives, print the tape again and measure the words again
  const again = () => { roll.print();size();wake() };
  document.fonts?.load('800 58px "Pretendard Variable"', '0123456789').then(again, () => {});
  document.fonts?.addEventListener?.('loadingdone', again);
  cv.addEventListener('webglcontextrestored', () => { dirty = true;wake() });
  cv.addEventListener('pointerdown', e => { grab = { x: e.clientX, turn };cv.setPointerCapture?.(e.pointerId);cv.classList.add('grab') });
  cv.addEventListener('pointermove', e => { if (grab) { turn = grab.turn - (e.clientX - grab.x) / Math.max(320, Math.min(W, 900)) * Math.PI * 1.5;wake() } });
  for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(x, () => { grab = null;cv.classList.remove('grab');turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI });
  cv.addEventListener('keydown', e => { const k = { ArrowLeft: 1, ArrowRight: -1 }[e.key];if (k) { e.preventDefault();turn += k * .22;wake() } });
  steps.forEach((b, i) => b.addEventListener('click', () => {
    const r = sec.getBoundingClientRect();scrollTo({ top: scrollY + r.top + BEATS[i].p * (r.height - H), behavior: still.matches ? 'auto' : 'smooth' });
  }));
  size();sec.classList.add('live');
  return { draw, size, at: () => ({ p, t: timeOf(Math.max(0, p)), beat, turn, W, H }), set turn(v) { turn = v;wake() }, info: gl.info };
}
