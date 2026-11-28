// Hand-drawn wobble for the "Your trip" doodle, built into the path data.
// (An SVG displacement filter did this before, but browsers move pixels in whole steps,
// which left small breaks and jagged edges along the lines.)
//
// wobble(d) samples a path every STEP units and nudges each point by a smooth noise field,
// so lines stay perfectly smooth at any size while still looking drawn by hand. The noise
// depends only on position, so the same shape always comes out the same.

const STEP = 1.5 // distance between samples, in drawing units
const AMP = 1 // largest nudge, in drawing units (the old filter used scale 2 = ±1)
const FREQ = 0.04 // wobbles per unit (the old filter's baseFrequency)

// Smooth value noise in [-1, 1], two octaves, from a fixed hash (no randomness between renders).
function hash(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function smooth(x, y, seed) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy, seed)
  const b = hash(ix + 1, iy, seed)
  const c = hash(ix, iy + 1, seed)
  const d = hash(ix + 1, iy + 1, seed)
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
}
const noise = (x, y, seed) => (smooth(x, y, seed) * 2 + smooth(x * 2, y * 2, seed + 7)) / 1.5 - 1

// k: the scale the shape is drawn at (e.g. a tree grown 1.7×), so the wobble keeps the same
// size and spacing on screen.
function nudge([x, y], k) {
  const f = FREQ * k
  return [x + (noise(x * f, y * f, 1) * AMP) / k, y + (noise(x * f, y * f, 2) * AMP) / k]
}

// Splits path data into absolute segments: lines, quadratic and cubic curves.
function parse(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || []
  const subpaths = []
  let cur = null
  let p = [0, 0]
  let start = [0, 0]
  let lastCtrl = null // for T and S
  let cmd = ''
  let i = 0
  const num = () => parseFloat(tokens[i++])
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++]
    const rel = cmd === cmd.toLowerCase()
    const pt = () => { const x = num(); const y = num(); return rel ? [p[0] + x, p[1] + y] : [x, y] }
    // Drawing on after Z without a new M starts a new subpath where the last one began.
    if (cur && cur.closed && !/[MmZz]/.test(cmd)) { cur = { start: p, segs: [], closed: false }; subpaths.push(cur) }
    switch (cmd.toUpperCase()) {
      case 'M': {
        p = pt(); start = p
        cur = { start: p, segs: [], closed: false }
        subpaths.push(cur)
        cmd = rel ? 'l' : 'L' // further pairs are lines
        lastCtrl = null
        break
      }
      case 'L': { const q = pt(); cur.segs.push([p, q]); p = q; lastCtrl = null; break }
      case 'H': { const x = num(); const q = [rel ? p[0] + x : x, p[1]]; cur.segs.push([p, q]); p = q; lastCtrl = null; break }
      case 'V': { const y = num(); const q = [p[0], rel ? p[1] + y : y]; cur.segs.push([p, q]); p = q; lastCtrl = null; break }
      case 'Q': { const c = pt(); const q = pt(); cur.segs.push([p, c, q]); lastCtrl = c; p = q; break }
      case 'T': {
        const c = lastCtrl ? [2 * p[0] - lastCtrl[0], 2 * p[1] - lastCtrl[1]] : p
        const q = pt(); cur.segs.push([p, c, q]); lastCtrl = c; p = q; break
      }
      case 'C': { const c1 = pt(); const c2 = pt(); const q = pt(); cur.segs.push([p, c1, c2, q]); lastCtrl = c2; p = q; break }
      case 'S': {
        const c1 = lastCtrl ? [2 * p[0] - lastCtrl[0], 2 * p[1] - lastCtrl[1]] : p
        const c2 = pt(); const q = pt(); cur.segs.push([p, c1, c2, q]); lastCtrl = c2; p = q; break
      }
      case 'Z': {
        if (p[0] !== start[0] || p[1] !== start[1]) cur.segs.push([p, start])
        cur.closed = true; p = start; lastCtrl = null
        break
      }
      default: i++ // unsupported command: skip a token rather than loop forever
    }
  }
  return subpaths
}

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
function at(seg, t) {
  const u = 1 - t
  if (seg.length === 2) return [seg[0][0] * u + seg[1][0] * t, seg[0][1] * u + seg[1][1] * t]
  if (seg.length === 3) {
    const [a, c, b] = seg
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
  }
  const [a, c1, c2, b] = seg
  return [
    u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0],
    u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1],
  ]
}

const fmt = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`

// Path data with the pencil wobble built in. k: see nudge().
export function wobble(d, k = 1) {
  let out = ''
  for (const sp of parse(d)) {
    const pts = [sp.start]
    for (const seg of sp.segs) {
      let len = 0
      for (let j = 1; j < seg.length; j++) len += dist(seg[j - 1], seg[j]) // control polygon: a safe upper bound
      const n = Math.max(1, Math.ceil((len * k) / STEP))
      for (let j = 1; j <= n; j++) pts.push(at(seg, j / n))
    }
    const w = pts.map((q) => nudge(q, k))
    if (sp.closed) w.pop() // the last point is the start again; Z closes it
    out += `M${fmt(w[0])}` + w.slice(1).map((q) => `L${fmt(q)}`).join('') + (sp.closed ? 'Z' : '')
  }
  return out
}

// A circle as a wobbly closed path.
export function wobbleCircle(cx, cy, r, k = 1) {
  const n = Math.max(12, Math.ceil((2 * Math.PI * r * k) / STEP))
  let out = ''
  for (let j = 0; j < n; j++) {
    const a = (j / n) * 2 * Math.PI
    out += `${j ? 'L' : 'M'}${fmt(nudge([cx + Math.cos(a) * r, cy + Math.sin(a) * r], k))}`
  }
  return out + 'Z'
}
