import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { optics } from './optics.js'

const { sin, cos, PI, abs } = Math,
  { lerp: mix } = T.MathUtils
const v = (...a) => new T.Vector3(...a),
  up = v(0, 1, 0)
const pt = (s, y, z) => v(500 - s, y, z).multiplyScalar(0.01)
// One uninterrupted optical surface covers the R4 loft, including the chin.
// All trim runs around the aft edge, outside the lens sweep.
const join = (a) => 131.5 - 8.8 * cos((a * PI) / 142) - 8.5 * cos((2 * a * PI) / 142)
export function stationPoint(u, w) {
  const a = w * 71
  return [
    u < 1
      ? 0.001 + (join(a) - 0.001) * u * u
      : u <= 2
        ? mix(join(a), 188, u - 1)
        : mix(188, 922, u - 2),
    a,
  ]
}
function carbon() {
  const n = 512,
    c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d'),
    map = ctx.createImageData(n, n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = (i + j) / 32,
        b = (i - j) / 32 + 24
      const d = (Math.floor(a) - Math.floor(b) + 48) % 4 < 2
      const h = d ? a : b
      const k = (i + j * n) * 4
      const q =
        29 +
        (d ? 15 : 5) * Math.sin(PI * (h - Math.floor(h))) +
        2.7 * Math.sin(PI * h * 17) +
        2 * sin((a + b) * PI * 23)
      map.data.set([q - 3, q, q + 4, 255], k)
    }
  ctx.putImageData(map, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
export function cockpit({ details, model, skin, point, normal, grid, glass, dims }) {
  const visor = new T.Group(),
    interior = new T.Group()
  visor.name = 'Clear wraparound dome'
  interior.name = 'Optical bay and tilt mechanism'
  details.add(visor, interior)
  const cam = optics()
  interior.add(cam)
  const paint = (name, color, metalness, roughness) =>
    new T.MeshStandardMaterial({ name, color, metalness, roughness, side: T.DoubleSide })
  const black = paint('Recessed black oxide', 0x080d12, 0.13, 0.61)
  const matt = paint('Flocked instrument bay', 0x141a21, 0.13, 0.83)
  const light = paint('Chamfered titanium', 0x98a0a5, 0.82, 0.31)
  const accent = paint('Champagne anodising', 0xc19353, 0.79, 0.34)
  const lock = paint('Bead blasted fasteners', 0x656e74, 0.73, 0.36)
  const frame = paint('Dark anodised rail', 0x2d3842, 0.66, 0.34)
  const seal = paint('Compression gasket', 0x101419, 0.04, 0.76)
  const braid = new T.MeshPhysicalMaterial({
    name: 'Satin twill · removable cap',
    map: carbon(),
    color: 0xf5f9ff,
    metalness: 0.25,
    roughness: 0.4,
    clearcoat: 0.44,
    clearcoatRoughness: 0.21,
    side: T.DoubleSide,
  })
  const layers = new Map()
  function put(geo, mat, parent = details) {
    if (!layers.has(parent)) layers.set(parent, new Map())
    const items = layers.get(parent)
    if (!items.has(mat)) items.set(mat, [])
    geo.deleteAttribute('uv')
    items.get(mat).push(geo.index ? geo.toNonIndexed() : geo)
  }
  function pipe(curve, rad, m, parent = details, closed = false) {
    const rail = new T.CatmullRomCurve3(curve, closed)
    put(new T.TubeGeometry(rail, Math.max(8, curve.length * 2), rad / 100, 8, closed), m, parent)
  }
  function disc(p, n, r, h, mat, parent = details, k = 24, r2 = r) {
    const g = new T.CylinderGeometry(r2 / 100, r / 100, h / 100, k)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, n))
    put(g.translate(...p.toArray()), mat, parent)
  }
  function bolt(p, n, scale = 1, parent = details) {
    for (const [r, h, e, m, k, r2] of [
      [1.99, 0.24, 0.04, black, 26, 1.94],
      [1.69, 0.28, 0.22, lock, 24, 1.51],
      [1.36, 0.09, 0.372, light, 24, 1.29],
      [0.73, 0.054, 0.42, black, 6, 0.73],
    ]) {
      disc(
        p.clone().addScaledVector(n, scale * e * 0.01),
        n,
        r * scale,
        h * scale,
        m,
        parent,
        k,
        r2 * scale
      )
    }
  }
  const box = (s, y, z, l, h, b, r, m, parent = interior) => {
    const g = new RoundedBoxGeometry(l * 0.01, h * 0.01, b * 0.01, 2, r * 0.01)
    put(g.translate(...pt(s, y, z).toArray()), m, parent)
  }
  const hood = grid(
    112,
    160,
    (u, f) => {
      const [s, a] = stationPoint(u, 4 * f - 2)
      const p = skin(s, a)
      if (!f || f === 1) p.z = 0
      if (u === 0) p.set(5, -0.054, 0)
      return [p, u, 1 - f]
    },
    glass,
    'Smoked optical canopy',
    visor
  )
  hood.userData.isShield = true
  hood.renderOrder = 4
  const norms = hood.geometry.attributes.normal
  for (let i = 0; i <= 112; i++)
    for (let j = 0; j <= 160; j++) {
      const [s, a] = stationPoint(i / 112, j / 40 - 2)
      const n = normal(s, a)
        .lerp(v(1, 0, 0), 1 - T.MathUtils.smoothstep(s, 0.001, 0.16))
        .normalize()
      norms.setXYZ(i * 161 + j, n.x, n.y, n.z)
    }
  function collar(profile, m, name, parent) {
    const obj = grid(
      profile.length - 1,
      160,
      (_, f, i) => {
        const [d, h] = profile[i],
          a = 284 * f - 142
        return [point(join(a) + d, a, h), i * 0.07, f * 11]
      },
      m,
      name,
      parent
    )
    return obj
  }
  collar(
    [
      [-4.3, -1.6],
      [-3.7, 0.15],
      [-3, 0.42],
      [1.7, 0.49],
      [2.5, 0.16],
      [2.8, -0.63],
      [2.3, -2],
      [-4.3, -1.6],
    ],
    seal,
    'Dome gasket',
    visor
  )
  collar(
    [
      [-2.32, 0.4],
      [-2.01, 0.78],
      [-1.82, 0.86],
      [0.6, 0.85],
      [1.66, 0.47],
    ],
    frame,
    'Dome cradle',
    visor
  )
  collar(
    [
      [-1.4, 0.87],
      [-1.15, 0.91],
      [-0.52, 0.92],
      [-0.15, 0.85],
    ],
    light,
    'Tapered steel flange',
    visor
  )
  collar(
    [
      [1.8, 0.4],
      [2.14, 0.61],
      [2.64, 0.54],
      [2.8, -0.18],
    ],
    accent,
    'Bronze reveal',
    details
  )
  collar(
    [
      [-7.02, -0.33],
      [-6.24, -0.19],
      [-3.6, -0.13],
    ],
    black,
    'Inner light baffle',
    visor
  )
  collar(
    [
      [-1.1, -4],
      [-0.6, -0.55],
      [0.92, -0.4],
      [1.4, -2.5],
    ],
    matt,
    'Cradle backing',
    interior
  )
  // The camera is supported from the rear. The inner liner sweeps out
  // to the dome joint without a deck in front of or below the objective.
  grid(
    26,
    160,
    (u, f) => {
      const a = f * 284 - 142
      const q = point(join(a) - 0.1, a, -1.22)
      const p = pt(108, 4 + 26 * cos((a * PI) / 142), 31 * sin((a * PI) / 142))
      return [p.lerp(q, u), u * 1.14, f * 9]
    },
    braid,
    'Carbon optical bulkhead',
    interior
  )
  const bulkGeo = new T.CircleGeometry(1, 80).scale(0.31, 0.26, 1)
  bulkGeo.rotateY(PI / 2).translate(3.92, 0.04, 0)
  put(bulkGeo, matt, interior)
  for (const sign of [-1, 1]) {
    for (const angle of [25, 63, 97, 122]) {
      const a = sign * angle,
        s = join(a) + 5.5
      bolt(point(s, a), normal(s, a), 0.67)
    }
    // Side rails remain outside the viewing cone. Sight lines leave
    // through the unbroken centre of the shell at all pitch angles.
    box(112, 4, sign * 22, 16, 18, 11.5, 1.8, frame)
    box(105, 4, sign * 22, 2.2, 14, 13.8, 0.95, black)
    for (const y of [-0.6, 8.6]) bolt(pt(103.96, y, sign * 26), v(1, 0, 0), 0.7, interior)
    for (const y of [17.5, 23.3]) {
      const dir = v(1, 0, 0)
      disc(pt(107.7, y, sign * 14.5), dir, 2.38, 1.5, light, interior, 6)
      disc(pt(106.4, y, sign * 14.5), dir, 1.96, 1.3, black, interior)
      disc(pt(105.65, y, sign * 14.5), dir, 1.64, 0.66, accent, interior)
      const lead = [
        [105.7, y, 14.5],
        [103.2, y, 17.4],
        [102.4, y - 1, 19.3],
        [102.8, 13, 22.4],
        [106, 10, 23.4],
      ]
      pipe(
        lead.map(([s, b, z]) => pt(s, b, sign * z)),
        0.6,
        y === 17.5 ? frame : seal,
        interior
      )
    }
    for (const y of [-12, -17]) bolt(pt(107.91, y, sign * 14.1), v(1, 0, 0), 0.89, interior)
    for (const a of [44, 89, 120])
      bolt(point(join(a) + 9, sign * a), normal(join(a) + 9, sign * a), 0.51, details)
  }
  for (let i = -4; i <= 4; i++) box(107, 4 + i * 3, 0, 1.95, 0.9, 17, 0.42, frame)
  for (const u of [0.23, 0.41, 0.55, 0.69, 0.81, 0.915, 1]) {
    const pts = Array.from({ length: 81 }, (_, j) => skin(...stationPoint(u, j / 20 - 2)))
    model.lines.push({ kind: 'glass', pts })
  }
  for (let i = -8; i < 8; i++) {
    const pts = Array.from({ length: 40 }, (_, j) => skin(...stationPoint(j / 39, i / 4)))
    model.lines.push({ kind: 'glass', pts })
  }

  for (const [parent, mats] of layers)
    for (const [m, arr] of mats) {
      const mesh = new T.Mesh(mergeGeometries(arr), m)
      mesh.name = m.name
      parent.add(mesh)
      arr.forEach((g) => g.dispose())
    }
  return { visor, interior }
}
