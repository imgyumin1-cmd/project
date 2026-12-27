// The athlete: one standard body for everyone, drawn from nothing but joints.
// Every part (shirt, shorts, arm, leg, shoe, head) is a tube: rings along a line through the joints, each ring with
// a front, a back, an outer and an inner radius. A bend fans the rings out round the joint, so knees and hips fold
// without the flesh collapsing. No model file: the numbers below are the whole body.
//
//   const body = makeAthlete(THREE);  scene.add(new THREE.Mesh(body.geometry, material));  body.set(joints);
//
// joints: {root,Lhip,Rhip,neck,Lsh,Rsh,Lel,Rel,Lwr,Rwr,Lkn,Rkn,Lan,Ran,Lto,Rto,Lhe,Rhe,head}: [x,y,z] in metres, y up,
// and, when known, toes: how far the toes bend at the ball of the foot (radians), sole: which way the rear foot points.
// Two attributes say what a point belongs to: `tube` (TUBE below) and `ring` (place along the line, then the cosine and
// sine of the angle round it: +cos = front, +sin = outer side). dress() turns them into skin, shirt, shorts, ...
export const TUBE = { hips: 0, shirt: 1, neck: 2, head: 3, arm: 4, leg: 5, hole: 6, shoe: 7 };
export const PART = { skin: 0, shirt: 1, shorts: 2, sock: 3, shoe: 4, sole: 5, hair: 6 };
export const SOCK = .71;                                                   // where the sock starts, from the hip (m)
export const hairline = (c, s) => .03 + .035 * c - .035 * Math.max(0, -c);     // hair above this height on the head
export const dress = (tube, q, c, s) =>
  tube === TUBE.shirt ? PART.shirt : tube === TUBE.hips || tube === TUBE.hole ? PART.shorts :
  tube === TUBE.shoe ? (s < -.35 ? PART.sole : PART.shoe) : tube === TUBE.leg && q > SOCK ? PART.sock :
  tube === TUBE.head && q > hairline(c, s) ? PART.hair : PART.skin;

// [place along the line, front, back, outer, inner, shift to the front]
const ARM = [
  [-.058, .004, .004, .004, .004], [-.05, .028, .028, .026, .026], [-.032, .047, .047, .044, .04], [-.005, .058, .056, .055, .05],
  [.03, .060, .057, .057, .05], [.08, .056, .055, .051, .046], [.13, .050, .052, .043, .041], [.18, .047, .047, .039, .038],
  [.235, .041, .041, .036, .035], [.27, .037, .038, .036, .036], [.29, .036, .038, .036, .037], [.32, .038, .037, .039, .038],
  [.36, .041, .037, .040, .037], [.41, .036, .034, .034, .032], [.47, .028, .028, .027, .025], [.52, .024, .024, .021, .020],
  [.55, .026, .025, .018, .017], [.575, .034, .031, .018, .017], [.61, .042, .038, .018, .016], [.645, .042, .039, .017, .015],
  [.68, .035, .036, .013, .012], [.71, .029, .031, .011, .010], [.735, .018, .020, .008, .008], [.745, .003, .003, .003, .003]];
const LEG = [
  [.05, .06, .06, .05, .05], [.09, .082, .084, .074, .068], [.15, .083, .082, .074, .068], [.22, .078, .075, .067, .063],
  [.30, .068, .063, .058, .056], [.37, .058, .054, .051, .051], [.42, .055, .051, .050, .050], [.44, .055, .049, .050, .050],
  [.47, .053, .049, .049, .048], [.51, .047, .055, .049, .046], [.56, .043, .066, .052, .047], [.61, .040, .066, .050, .045],
  [.67, .036, .053, .042, .039], [.73, .032, .040, .034, .033], [.79, .030, .034, .030, .030], [.83, .034, .036, .033, .033],
  [.86, .036, .040, .034, .034], [.888, .03, .034, .03, .03], [.9, .004, .004, .004, .004]];
const LEGHOLE = [
  [-.06, .01, .01, .01, .01], [-.055, .05, .06, .040, .04], [-.035, .074, .088, .058, .058], [0, .094, .104, .074, .076],
  [.04, .104, .109, .086, .084], [.10, .107, .107, .095, .088], [.18, .105, .103, .098, .090], [.245, .104, .102, .099, .092], [.252, .101, .099, .096, .089],
  [.247, .088, .086, .082, .076], [.20, .07, .07, .064, .06]];
const HIPS = [
  [-.115, .006, .006, .006, .006], [-.105, .045, .05, .06, .06], [-.075, .078, .092, .118, .118], [-.03, .098, .122, .158, .158],
  [.01, .102, .126, .168, .168], [.035, .098, .118, .162, .162], [.06, .084, .100, .142, .142], [.09, .07, .08, .115, .115],
  [.10, .01, .01, .01, .01]];
const SHIRT = [                 // the hem hangs over the shorts and is turned in, so that there is no gap to look through
  [.05, .07, .08, .11, .11], [.034, .094, .112, .156, .156], [.028, .106, .130, .171, .171], [.032, .109, .133, .174, .174],
  [.06, .108, .121, .167, .167], [.10, .105, .108, .155, .155], [.16, .101, .097, .144, .144],
  [.22, .104, .097, .145, .145], [.29, .115, .107, .156, .156], [.36, .124, .116, .167, .167], [.42, .119, .118, .171, .171],
  [.46, .102, .110, .166, .166], [.49, .084, .097, .149, .149], [.515, .070, .082, .117, .117], [.533, .061, .070, .086, .086],
  [.548, .056, .061, .068, .068], [.55, .01, .01, .01, .01]];
const NECK = [
  [.0, .02, .02, .02, .02], [.01, .058, .06, .066, .066], [.05, .052, .056, .056, .056], [.09, .049, .054, .052, .052],
  [.13, .046, .054, .050, .050], [.16, .01, .01, .01, .01]];
const HEAD = [   // measured from the middle of the head, chin to crown
  [-.118, .003, .003, .003, .003, .050], [-.112, .020, .020, .020, .020, .048], [-.096, .042, .040, .038, .038, .036],
  [-.07, .066, .056, .053, .053, .020], [-.04, .081, .075, .063, .063, .010], [0, .091, .092, .072, .072, 0],
  [.04, .090, .100, .077, .077, 0], [.075, .075, .088, .068, .068, 0], [.10, .047, .060, .046, .046, 0],
  [.112, .020, .026, .020, .020, 0], [.116, .003, .003, .003, .003, 0]];
const SHOE = [   // heel to toe: place, half width, height
  [-.077, .002, .022], [-.076, .010, .040], [-.071, .022, .060], [-.056, .031, .082], [-.025, .036, .092], [.015, .037, .090], [.055, .039, .074],
  [.095, .045, .059], [.13, .047, .049], [.16, .043, .041], [.185, .034, .034], [.203, .018, .026], [.21, .003, .018]];

export function makeAthlete(THREE, { seg = 20, step = .013 } = {}) {
  const mono = (rows) => {                       // a smooth, never overshooting curve through the rows (Fritsch-Carlson)
    const n = rows.length, x = rows.map(r => r[0]), w = rows[0].length;
    const cols = [];
    for (let c = 1; c < Math.max(w, 6); c++) {
      const y = rows.map(r => r[c] ?? 0), d = [], m = [];
      for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / ((x[i + 1] - x[i]) || 1e-9));
      for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
      cols.push({ y, m });
    }
    return cols.map(({ y, m }) => (i, u) => {
      const h = x[i + 1] - x[i], u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1];
    });
  };
  const rings = (rows, st = step) => {
    const f = mono(rows), out = [];
    for (let i = 0; i < rows.length - 1; i++) {
      const L = Math.abs(rows[i + 1][0] - rows[i][0]), k = Math.max(1, Math.round(L / st));
      for (let j = 0; j < k; j++) out.push([rows[i][0] + (rows[i + 1][0] - rows[i][0]) * j / k, ...f.map(g => g(i, j / k))]);
    }
    const z = rows[rows.length - 1];out.push([z[0], z[1], z[2] ?? 0, z[3] ?? 0, z[4] ?? 0, z[5] ?? 0]);
    return out;
  };
  const arm = rings(ARM), leg = rings(LEG), hole = rings(LEGHOLE), hips = rings(HIPS), shirt = rings(SHIRT), neck = rings(NECK), head = rings(HEAD, .011), shoe = rings(SHOE, .012);

  // the grid of every part, in one mesh
  const parts = [];let nv = 0;
  const idx = [];
  const part = (name, side, rows) => {
    const n = rows.length, at = nv;
    const turn = name === 'shoe' ? side < 0 : side > 0;                    // one side is the other's mirror image
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const a = at + i * seg + j, b = at + i * seg + (j + 1) % seg, c = a + seg, d = b + seg;
      if (turn) idx.push(a, b, c, b, d, c);else idx.push(a, c, b, b, c, d);
    }
    parts.push({ name, side, rows, at, n });nv += n * seg;
  };
  part('hips', 0, hips);part('shirt', 0, shirt);part('neck', 0, neck);part('head', 0, head);
  for (const s of [1, -1]) { part('arm', s, arm);part('leg', s, leg);part('hole', s, hole);part('shoe', s, shoe) }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tube = new Float32Array(nv), grid = new Float32Array(nv * 3);
  const cs = [], sn = [];
  for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2;cs.push(Math.cos(a));sn.push(Math.sin(a)) }
  for (const p of parts) for (let i = 0; i < p.n; i++) for (let j = 0; j < seg; j++) {
    const k = p.at + i * seg + j;tube[k] = TUBE[p.name];grid[k * 3] = p.rows[i][0];grid[k * 3 + 1] = cs[j];grid[k * 3 + 2] = sn[j];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tube', new THREE.BufferAttribute(tube, 1));
  geometry.setAttribute('ring', new THREE.BufferAttribute(grid, 3));
  geometry.setIndex(idx);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);   // it moves: never culled by a stale size

  /* small vector tools on plain arrays */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1;return [a[0] / l, a[1] / l, a[2] / l] };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const go = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

  // one ring: its middle P, the way the line runs T, the side it calls outer W. down: the line runs from the body outwards
  const lay = (p, i, P, T, W, down, bump) => {
    const w = nrm(go(W, T, -dot(W, T))), f = down ? cross(w, T) : cross(T, w), r = p.rows[i], s = p.side || 1;
    // cross() above gives the front for the body's right side; the outer side is mirrored on the left
    const c = r[5] ? go(P, f, r[5]) : P;
    for (let j = 0; j < seg; j++) {
      const k = (p.at + i * seg + j) * 3, x = cs[j], z = sn[j];
      let a = x > 0 ? x * r[1] : x * r[2], b = z > 0 ? z * r[3] : z * r[4];
      if (bump) { const q = bump(r[0], x, z);a += q }
      pos[k] = c[0] + f[0] * a + w[0] * b * s;pos[k + 1] = c[1] + f[1] * a + w[1] * b * s;pos[k + 2] = c[2] + f[2] * a + w[2] * b * s;
    }
  };
  // a line with one bend: A, then L1 along to B, then on to C. zone: how far from the bend the rings start to turn
  const bent = (A, B, C, s, L1, zone, keep) => {
    const d1 = nrm(sub(B, A)), d2 = nrm(sub(C, B)), l1 = Math.hypot(...sub(B, A)), l2 = Math.hypot(...sub(C, B));
    const u = (s - (L1 - zone)) / (2 * zone), k = l1 / L1;
    if (u <= 0) return [go(A, d1, s * k), d1];
    if (u >= 1) return [go(B, d2, s - L1), d2];
    const T = nrm(mix(d1, d2, ease(u)));
    const sharp = s < L1 ? go(B, d1, (s - L1)) : go(B, d2, s - L1);
    const a = go(B, d1, -zone), b = go(B, d2, zone), soft = mix(mix(a, B, u), mix(B, b, u), u);
    return [mix(soft, sharp, keep), T];
  };

  function set(J) {
    const lat = nrm(sub(J.Rhip, J.Lhip)), sho = nrm(sub(J.Rsh, J.Lsh)), t = nrm(sub(J.neck, J.root)), Lt = Math.hypot(...sub(J.neck, J.root));
    // the pelvis follows the thighs a little, and the back curves between it and the chest
    const th = nrm([(J.root[0] * 2 - J.Lkn[0] - J.Rkn[0]), (J.root[1] * 2 - J.Lkn[1] - J.Rkn[1]), (J.root[2] * 2 - J.Lkn[2] - J.Rkn[2])]);
    const pel = nrm(mix(t, go(th, lat, -dot(th, lat)), .24)), up = go(pel, t, -2 * dot(pel, t)), che = nrm([-up[0], -up[1], -up[2]]);
    const spine = s => {
      const u = s / .5;
      if (u <= 0) return [go(J.root, pel, s), pel, lat];
      if (u >= 1) return [go(J.neck, che, (s - .5)), che, sho];
      const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
      const P = [0, 1, 2].map(q => a * J.root[q] + b * Lt * pel[q] + c * J.neck[q] + d * Lt * che[q]);
      const T = nrm([0, 1, 2].map(q => (6 * u2 - 6 * u) * J.root[q] + (3 * u2 - 4 * u + 1) * Lt * pel[q] + (6 * u - 6 * u2) * J.neck[q] + (3 * u2 - 2 * u) * Lt * che[q]));
      return [P, T, nrm(mix(lat, sho, ease(u)))];
    };
    const base = go(J.neck, che, .0), hd = nrm(sub(J.head, base));
    const face = nrm(go(cross(hd, sho), hd, 0));                      // where the face looks: square to the neck, a touch down
    const crown = nrm(go(hd, face, -.16));
    for (const p of parts) {
      const s = p.side;
      for (let i = 0; i < p.n; i++) {
        const q = p.rows[i][0];let P, T, W = lat;
        if (p.name === 'hips') { [P, T] = spine(Math.min(q, 0));if (q > 0) [P, T] = spine(q);lay(p, i, P, T, lat, false) }
        else if (p.name === 'shirt') { [P, T, W] = spine(q);lay(p, i, P, T, W, false) }
        else if (p.name === 'neck') {
          const u = ease(q / .16), a = go(go(J.neck, che, .015), nrm(cross(che, sho)), -.004), b = go(go(J.head, crown, -.022), face, -.018);
          P = mix(a, b, q / .16);T = nrm(mix(che, nrm(sub(b, a)), .3 + .7 * u));lay(p, i, P, T, sho, false);
        }
        else if (p.name === 'head') lay(p, i, go(J.head, crown, q), crown, sho, false, NOSE);
        else if (p.name === 'arm') {
          const a = s > 0 ? J.Rsh : J.Lsh, b = s > 0 ? J.Rel : J.Lel, c = s > 0 ? J.Rwr : J.Lwr;
          [P, T] = bent(a, b, c, q, .29, .05, .55);lay(p, i, P, T, sho, true);
        }
        else if (p.name === 'leg') {
          const a = s > 0 ? J.Rhip : J.Lhip, b = s > 0 ? J.Rkn : J.Lkn, c = s > 0 ? J.Ran : J.Lan;
          [P, T] = bent(a, b, c, q, .44, .075, .62);lay(p, i, P, T, lat, true, KNEE);
        }
        else if (p.name === 'hole') {
          const a = s > 0 ? J.Rhip : J.Lhip, b = s > 0 ? J.Rkn : J.Lkn, d = nrm(sub(b, a)), dn = [-pel[0], -pel[1], -pel[2]];
          const u = ease((q + .06) / .12);P = go(a, u < 1 ? nrm(mix(dn, d, u)) : d, q);T = nrm(mix(dn, d, u));lay(p, i, P, T, lat, true);
        }
        else {                                                        // the shoe: flat sole, bends at the ball
          const an = s > 0 ? J.Ran : J.Lan, he = s > 0 ? J.Rhe : J.Lhe, to = s > 0 ? J.Rto : J.Lto;
          const fw = nrm(J.sole ? J.sole : sub(to, he)), u0 = nrm(cross(lat, fw)), r = p.rows[i];
          const flat = u => go(go(an, u0, -.088), fw, u);
          let c = flat(q), f = fw, u1 = u0;
          const bend = Array.isArray(J.toes) ? J.toes[0] : J.toes || 0;
          if (q > .125 && bend) {
            const k = bend * ease((q - .125) / .03 + .35), cc = Math.cos(k), ss = Math.sin(k);
            f = [0, 1, 2].map(z => fw[z] * cc + u0[z] * ss);u1 = [0, 1, 2].map(z => u0[z] * cc - fw[z] * ss);c = go(flat(.125), f, q - .125);
          }
          const w = nrm(cross(f, u1));
          for (let j = 0; j < seg; j++) {
            const k = (p.at + i * seg + j) * 3, x = cs[j], z = sn[j];
            const b = Math.sign(x) * Math.pow(Math.abs(x), .8) * r[1] * (x > 0 ? 1.06 : .94) * s, h = z > 0 ? Math.pow(z, .85) * (r[2] - .012) + .012 : .012 + z * .012;
            pos[k] = c[0] + w[0] * b + u1[0] * h;pos[k + 1] = c[1] + w[1] * b + u1[1] * h;pos[k + 2] = c[2] + w[2] * b + u1[2] * h;
          }
        }
      }
      // which way every point of the grid faces
      const flip = p.name === 'arm' || p.name === 'leg' || p.name === 'hole' ? 1 : -1;
      const sg = (s || 1) * flip;                                       // outwards on every part
      for (let i = 0; i < p.n; i++) for (let j = 0; j < seg; j++) {
        const at = (a, b) => (p.at + a * seg + (b + seg) % seg) * 3;
        const a = at(Math.max(0, i - 1), j), b = at(Math.min(p.n - 1, i + 1), j), c = at(i, j - 1), d = at(i, j + 1), k = at(i, j);
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[c], vy = pos[d + 1] - pos[c + 1], vz = pos[d + 2] - pos[c + 2];
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;const l = (Math.hypot(x, y, z) || 1) * sg;
        nor[k] = -x / l;nor[k + 1] = -y / l;nor[k + 2] = -z / l;
      }
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
  }
  const NOSE = (h, x, z) => x > 0 ? .020 * Math.exp(-((h + .022) ** 2) / .00042 - z * z / .045) - .006 * Math.exp(-((h - .008) ** 2) / .00025 - z * z / .35) : 0;
  const KNEE = (s, x, z) => x > 0 ? .006 * Math.exp(-((s - .435) ** 2) / .0011 - z * z / .3) : 0;
  return { geometry, set, parts };
}
