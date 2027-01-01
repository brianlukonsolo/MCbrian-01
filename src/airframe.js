import { addSurfaces } from './surfaces.js'
import spec from './spec.json' with { type: 'json' }
import * as T from 'three'
import { createPropeller } from './propeller.js'

// Stations in the Max side view, measured relative to a ten-unit airframe.
// X goes forward, Y up, Z to starboard. Units are relative, not metres.
export const stations = [
  // x      half beam    deck     keel     ridge
  [-4.22, 0.17, 0.36, 0.02, 0.36],
  [-3.95, 0.246, 0.333, -0.041, 0.333],
  [-3.62, 0.336, 0.319, -0.155, 0.319],
  [-3.02, 0.424, 0.32, -0.292, 0.32],
  [-2.6, 0.453, 0.321, -0.323, 0.321],
  [-2.0, 0.461, 0.322, -0.347, 0.322],
  [-1.35, 0.466, 0.325, -0.365, 0.325],
  [-0.62, 0.469, 0.327, -0.381, 0.327],
  [0.0, 0.47, 0.328, -0.391, 0.338],
  [0.7, 0.47, 0.329, -0.397, 0.366],
  [1.42, 0.47, 0.33, -0.4, 0.402],
  [2.08, 0.47, 0.33, -0.4, 0.442],
  [2.81, 0.47, 0.33, -0.4, 0.486],
  [3.38, 0.47, 0.33, -0.4, 0.523],
  [3.68, 0.47, 0.33, -0.4, 0.566],
  [4.56, 0.165, 0.204, -0.142, 0.204],
]
export const halfSpan = 6.65
export const glassStart = 14
const v = (x, y, z) => new T.Vector3(x, y, z)
const mix = T.MathUtils.lerp

// The roof apex sits forward of the shoulder. Connecting it directly to the
// two front shoulders produces the triangular side panes in the source.
export function bodySection([x, beam, deck, keel, ridge], i) {
  const dz = i === glassStart ? 0.52 : 0
  const mid = (deck + keel) / 2,
    h = (deck - keel) / 2
  const a = [v(x + dz, ridge, 0)]
  for (let j = 1; j <= 8; j++) {
    const t = (j * Math.PI) / 8
    const p = v(x, mid + h * Math.cos(t), j === 8 ? 0 : beam * Math.sin(t))
    if (j === 1 && x >= 0) {
      const f = Math.min(1, x / 3.68)
      p.z = beam * mix(0.3827, 0.735, f)
      p.y = mix(p.y, x === 4.56 ? 0.128 : 0.223, f)
    }
    if (j === 2 && x > 0) {
      p.z = beam * mix(0.7071, 0.845, Math.min(x / 3.68, 1))
      if (x === 4.56) p.y = 0.099
    }
    if (x === 4.56 && j === 3) p.y = 0.07
    a.push(p)
  }
  for (let j = 7; j > 0; j--) a.push(v(a[j].x, a[j].y, -a[j].z))
  return a
}

export function createAirframe() {
  const exterior = new T.Group()
  exterior.name = 'MCbrian 01'
  const wood = new T.MeshStandardMaterial({
    name: 'Honey birch',
    color: 0xe5c18b,
    roughness: 0.5,
    metalness: 0.065,
  })
  const glass = new T.MeshStandardMaterial({
    name: 'Smoked glazing',
    color: 0x506780,
    metalness: 0.46,
    roughness: 0.31,
    flatShading: true,
  })
  const trim = new T.MeshStandardMaterial({ name: 'Glazing seal', color: 0x2f3339, roughness: 0.45 })
  // Master construction lines serve both the browser and the dimension sheet.
  const lines = []
  const trace = (kind, pts, closed = false) =>
    lines.push({ kind, pts: closed ? [...pts, pts[0]] : pts })
  function loft(name, kind, rings, options = {}) {
    const { rails, cap, pane, crease = 50, axis = 'x', cuts = [] } = options
    const n = rings[0].length
    const triangles = []
    const push = (a, b, c, g = 0) => triangles.push({ pts: [a, b, c], g })
    for (let i = 0; i < rings.length; i++) {
      const row = rings[i]
      trace(kind, row, true)
      if (!i) continue
      const prev = rings[i - 1]
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n
        const m = pane && i === glassStart + 1 && (j === 0 || k === 0) ? 1 : 0
        // Align both diagonals with the outer edge of the windshield.
        if (j === 0) {
          push(prev[j], prev[k], row[k], m)
          push(prev[j], row[k], row[j], m)
        } else {
          push(prev[j], prev[k], row[j], m)
          push(prev[k], row[k], row[j], m)
        }
      }
    }
    const first = rings[0],
      last = rings.at(-1)
    const centre = (row) => row.reduce((c, p) => c.add(p), v(0, 0, 0)).divideScalar(n)
    const start = centre(first),
      end = cap || centre(last)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      push(first[k], first[j], start, 2)
      push(last[j], last[k], end, 2)
      if (!rails || rails.includes(j))
        trace(kind, cap ? [...rings.map((r) => r[j]), cap] : rings.map((r) => r[j]))
    }
    // Handle mirrored halves identically, orienting normals by signed volume.
    const flip = triangles.reduce((sum, { pts: [a, b, c] }) => sum + a.dot(b.clone().cross(c)), 0) < 0
    const adjacent = new Map()
    for (const face of triangles) {
      if (flip) face.pts.reverse()
      const [a, b, c] = face.pts
      face.normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      for (const p of face.pts) {
        if (!adjacent.has(p)) adjacent.set(p, [])
        adjacent.get(p).push(face)
      }
    }
    const pos = [],
      norms = [],
      uvs = []
    const cos = Math.cos((crease * Math.PI) / 180)
    triangles.sort((a, b) => Number(a.g === 1) - Number(b.g === 1))
    for (const f of triangles) {
      for (const p of f.pts) {
        const normal = v(0, 0, 0)
        for (const a of adjacent.get(p)) {
          if (a.g === f.g && a.normal.dot(f.normal) > cos) normal.add(a.normal)
        }
        pos.push(...p.toArray())
        norms.push(...normal.normalize().toArray())
        if (axis === 'x') uvs.push(p.x / 3.5, (p.y + p.z * 0.35) / 1.7)
        if (axis === 'z') uvs.push(p.z / 3.5, (p.x + p.y * 0.2) / 1.7)
        if (axis === 'y') uvs.push(p.y / 3.5, (p.x + p.z * 0.2) / 1.7)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(norms, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    if (pane) {
      const count = triangles.findIndex((face) => face.g === 1) * 3
      geo.addGroup(0, count, 0)
      geo.addGroup(count, pos.length / 3 - count, 1)
    }
    const mesh = new T.Mesh(geo, pane ? [wood, glass] : wood)
    mesh.name = name
    exterior.add(mesh)
    for (const pts of cuts) trace(kind, pts)
    return mesh
  }

  const body = stations.map(bodySection)
  loft('Faceted fuselage and canopy', 'body', body, { cap: v(5, 0, 0), pane: true, crease: 38 })
  const a = body[glassStart],
    b = body[glassStart + 1]
  const border = [a[0], a[1], b[1], b[0], b[15], a[15], a[0]]
  trace('glass', border)
  for (const i of [1, 15]) trace('glass', [a[0], b[i]])
  for (let i = 1; i < border.length; i++) {
    const delta = border[i].clone().sub(border[i - 1])
    const seal = new T.Mesh(new T.CylinderGeometry(0.0075, 0.0075, delta.length() + 0.004, 8), trim)
    seal.position.copy(border[i - 1]).lerp(border[i], 0.5)
    seal.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize())
    seal.name = 'Window surround ' + i
    exterior.add(seal)
  }

  const { controls, controlMaterial } = addSurfaces({ loft, trace, exterior }, spec)
  const prop = createPropeller()
  exterior.add(prop)
  prop.updateMatrixWorld(true)
  // Retain the actual blade twist in technical views, without dense tessellation.
  prop.traverse((m) => {
    if (!m.isMesh || m.userData.detail) return
    const attr = m.geometry.attributes.position
    const blade = m.name.includes('blade'),
      n = blade ? 24 : 40
    const p = (i) => new T.Vector3().fromBufferAttribute(attr, i).applyMatrix4(m.matrixWorld)
    const rings = []
    for (let i = 1; i < attr.count - 1; i += n)
      rings.push(Array.from({ length: n }, (_, j) => p(i + j)))
    rings.forEach((r, i) => {
      if (i === 0 || i === rings.length - 1 || (blade && i % 3 === 0)) trace('prop', r, true)
    })
    for (let j = 0; j < n; j += blade ? 6 : 10)
      trace(
        'prop',
        rings.map((r) => r[j])
      )
  })
  return { exterior, prop, lines, wood, glass, body, controls, controlMaterial }
}
