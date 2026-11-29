// The trip's stick figures. One design for everyone; the driver wears a cap
// (sunglasses in the top-down view).
// All sizes are in SVG units at scale 1, measured from the feet (y = 0) upward.

export const FIGURE = {
  color: '#ff6a14',
  face: '#2a1d14',
  cap: '#f5f2ee',
  shades: '#111111',
  head: 14, // head radius
  line: 2, // stroke width
  torso: 50,
  leg: 43,
  foot: 6,
  shoulderDrop: 2, // shoulders sit just below the neck
  arm: 50,
  armAngle: 20, // degrees away from the body, seen from the front
  elbow: 1.5,
  knee: 2,
  stance: 9,
  turn: 0.45, // how far a turned figure faces sideways
  eye: { size: 0.13, spacing: 0.24, height: -0.03 }, // relative to head radius
  mouth: { width: 0.28, height: 0.41, curve: 0.1 },
}

const F = FIGURE

// Midpoint between two points, nudged sideways (for elbows and knees of a turned figure).
const nudged = (a, b, dx) => [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2]

// Midpoint pushed outward, perpendicular to the limb (front-facing figure).
function outward(a, b, amount, side) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy)
  let px = -dy / l
  let py = dx / l
  if (px * side < 0) { px = -px; py = -py }
  return [(a[0] + b[0]) / 2 + px * amount, (a[1] + b[1]) / 2 + py * amount]
}

const pts = (...p) => p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')

export function Face({ cx, cy, r, mood = 'happy', shift = 0, squeeze = 0 }) {
  const fx = cx + shift
  const gap = r * F.eye.spacing * (1 - squeeze)
  const ey = cy + r * F.eye.height
  const er = r * F.eye.size * 0.8
  const my = cy + r * F.mouth.height
  const mw = r * F.mouth.width * (1 - squeeze * 0.8)
  const lw = Math.max(1, r * 0.115)
  return (
    <g>
      <circle cx={fx - gap} cy={ey} r={er} fill={F.face} />
      <circle cx={fx + gap} cy={ey} r={er} fill={F.face} />
      {mood === 'waiting'
        ? <path d={`M${fx - mw} ${my} L${fx + mw} ${my}`} stroke={F.face} strokeWidth={lw} strokeLinecap="round" />
        : <path d={`M${fx - mw} ${my} Q${fx} ${my + r * F.mouth.curve * 2} ${fx + mw} ${my}`} fill="none" stroke={F.face} strokeWidth={lw} strokeLinecap="round" />}
    </g>
  )
}

function Cap({ cx, cy, r, dir = 1 }) {
  return (
    <g>
      <path d={`M${cx - r} ${cy - r * 0.2} A${r} ${r} 0 0 1 ${cx + r} ${cy - r * 0.2} Z`} fill={F.cap} stroke={F.face} strokeWidth={0.8} strokeOpacity={0.5} />
      <path d={`M${cx + dir * r * 0.55} ${cy - r * 0.2} L${cx + dir * r * 1.45} ${cy - r * 0.12}`} stroke={F.cap} strokeWidth={3} strokeLinecap="round" />
    </g>
  )
}

// Dark sunglasses over the eyes, with arms running to the sides of the head.
function Sunglasses({ cx, cy, r }) {
  const ey = cy + r * F.eye.height
  const off = r * 0.3 // lens centre from the middle of the face
  const w = r * 0.46
  const h = r * 0.34
  const lw = Math.max(0.9, r * 0.09)
  return (
    <g>
      <path d={`M${cx - r * 0.96} ${ey - h * 0.25} L${cx - off - w / 2} ${ey - h * 0.25} M${cx + off + w / 2} ${ey - h * 0.25} L${cx + r * 0.96} ${ey - h * 0.25}`} stroke={F.shades} strokeWidth={lw} strokeLinecap="round" />
      <path d={`M${cx - off + w / 2} ${ey - h * 0.3} Q${cx} ${ey - h * 0.6} ${cx + off - w / 2} ${ey - h * 0.3}`} fill="none" stroke={F.shades} strokeWidth={lw} strokeLinecap="round" />
      {[-1, 1].map((side) => {
        const lx = cx + side * off
        return (
          <g key={side}>
            <rect x={lx - w / 2} y={ey - h / 2} width={w} height={h} rx={h * 0.45} fill={F.shades} />
            <path d={`M${lx - w * 0.28} ${ey - h * 0.12} L${lx - w * 0.05} ${ey - h * 0.28}`} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={lw * 0.7} strokeLinecap="round" />
          </g>
        )
      })}
    </g>
  )
}

// Full standing figure. facing: -1 left, 0 front, 1 right.
// waiting: idle animation for people without a seat (tapping a foot, checking the time).
// delay offsets that animation in seconds so several waiting people don't move together.
export function StickFigure({ x = 0, y = 0, scale = 1, facing = 0, mood = 'happy', driver = false, waiting = false, delay = 0, title, onClick, className }) {
  const dir = facing
  const s = dir ? F.turn : 0
  const R = F.head
  const hip = [0, -F.leg]
  const neck = [dir * s * 2, -F.leg - F.torso]
  const head = [neck[0], neck[1] - R + 1.2]
  const sh = [neck[0], neck[1] + F.shoulderDrop]

  const sw = F.stance * (1 - 0.55 * s)
  const lf = [-sw, dir > 0 ? 0 : -s * 1.5]
  const rf = [sw, dir < 0 ? 0 : -s * 1.5]
  const lk = dir ? nudged(hip, lf, dir * (F.knee * 0.8 + 1) * s) : outward(hip, lf, F.knee * 0.6, -1)
  const rk = dir ? nudged(hip, rf, dir * (F.knee + 1) * s) : outward(hip, rf, F.knee, -1)

  const a = (F.armAngle * Math.PI / 180) * (1 - 0.6 * s)
  const ax = Math.sin(a) * F.arm
  const ay = Math.cos(a) * F.arm
  const lh = [sh[0] - ax + dir * s * 4, sh[1] + ay]
  const rh = [sh[0] + ax + dir * s * 4, sh[1] + ay]
  const le = dir ? nudged(sh, lh, -dir * (F.elbow + 1) * s * 1.2) : outward(sh, lh, F.elbow, -1)
  const re = dir ? nudged(sh, rh, -dir * (F.elbow + 1) * s * 1.2) : outward(sh, rh, F.elbow, 1)
  const footL = dir ? dir * F.foot : -F.foot
  const footR = dir ? dir * F.foot : F.foot

  if (waiting) {
    // The front arm (on the side the figure faces) and the front foot are the ones that move.
    const fwd = dir || -1
    const frontHand = fwd < 0 ? lh : rh
    const frontElbow = fwd < 0 ? le : re
    const backHand = fwd < 0 ? rh : lh
    const backElbow = fwd < 0 ? re : le
    const frontFoot = fwd < 0 ? lf : rf
    // Watch pose: upper arm hangs down a little forward, forearm held level in front of the chest.
    const wElbow = [sh[0] + fwd * 4, sh[1] + 25]
    const wWrist = [sh[0] + fwd * 20, sh[1] + 20]
    const band = [sh[0] + fwd * 15, sh[1] + 21] // the watch, near the wrist
    const t = { animationDelay: `${-delay}s` }
    return (
      <g className={`${className || ''} waiting`} transform={`translate(${x} ${y}) scale(${scale})`} onClick={onClick}>
        {title && <title>{title}</title>}
        <g fill="none" stroke={F.color} strokeWidth={F.line} strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${pts(lf, lk, hip, rk, rf)}`} />
          {/* back foot stays put; the front foot's toe taps, pivoting on the heel */}
          <path d={`M${(fwd < 0 ? rf : lf)[0]} ${(fwd < 0 ? rf : lf)[1]} h${fwd < 0 ? footR : footL}`} />
          <path className="tap-toe" style={{ ...t, transformOrigin: fwd < 0 ? '100% 50%' : '0% 50%' }} d={`M${frontFoot[0]} ${frontFoot[1]} h${fwd * F.foot}`} />
          <path d={`M${pts(hip, neck)}`} />
          <path d={`M${pts(backHand, backElbow, sh)}`} />
          <path className="arm-rest" style={t} d={`M${pts(sh, frontElbow, frontHand)}`} />
          <g className="arm-watch" style={t}>
            <path d={`M${pts(sh, wElbow, wWrist)}`} />
            <rect x={band[0] - 2.6} y={band[1] - 3.4} width={5.2} height={5.2} rx={1.2} fill={F.face} stroke={F.color} strokeWidth={1.6} />
          </g>
        </g>
        <g className="head-look" style={{ ...t, transformOrigin: '50% 100%' }}>
          <circle cx={head[0]} cy={head[1]} r={R} fill={F.color} stroke={F.color} strokeWidth={F.line} />
          <Face cx={head[0]} cy={head[1]} r={R} mood="waiting" shift={dir * s * R * 0.32} squeeze={0.3 * s} />
        </g>
      </g>
    )
  }

  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${scale})`} onClick={onClick}>
      {title && <title>{title}</title>}
      <g fill="none" stroke={F.color} strokeWidth={F.line} strokeLinecap="round" strokeLinejoin="round">
        <path d={`M${pts(lf, lk, hip, rk, rf)}`} />
        <path d={`M${lf[0]} ${lf[1]} h${footL} M${rf[0]} ${rf[1]} h${footR}`} />
        <path d={`M${pts(hip, neck)}`} />
        <path d={`M${pts(lh, le, sh, re, rh)}`} />
      </g>
      <circle cx={head[0]} cy={head[1]} r={R} fill={F.color} stroke={F.color} strokeWidth={F.line} />
      <Face cx={head[0]} cy={head[1]} r={R} mood={mood} shift={dir * s * R * 0.32} squeeze={0.3 * s} />
      {driver && <Cap cx={head[0]} cy={head[1]} r={R} dir={dir || 1} />}
    </g>
  )
}

// Seen from above in a seat: head and shoulders, looking up at you.
export function SeatedFigure({ x = 0, y = 0, driver = false, title, onClick, className }) {
  const r = 11
  return (
    <g className={className} transform={`translate(${x} ${y})`} onClick={onClick}>
      {title && <title>{title}</title>}
      <path d="M-14 20 Q0 8 14 20" fill="none" stroke={F.color} strokeWidth={F.line} strokeLinecap="round" />
      <circle cx={0} cy={-2} r={r} fill={F.color} />
      <Face cx={0} cy={-2} r={r} />
      {driver && <Sunglasses cx={0} cy={-2} r={r} />}
    </g>
  )
}
