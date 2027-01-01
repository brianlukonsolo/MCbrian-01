import { cockpit, stationPoint } from './cockpit.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const { PI, sin, cos, sqrt } = Math
const xAxis = new T.Vector3(1, 0, 0),
  yAxis = new T.Vector3(0, 1, 0)
const v = (...a) => new T.Vector3(...a)
const clamp = T.MathUtils.clamp,
  mix = T.MathUtils.lerp
// Stations aft, half-beam, fair deck, keel and crown. The nose ridge and
// window brow are faired into continuous curves over the R2 stations.
const profile = [
  [0, 0.012, -5.39, -5.41, -5.39],
  [0.5, 2.14, -3.24, -7.5, -3.24],
  [2, 4.44, -1.12, -9.5, -1.12],
  [5.5, 7.28, 1.8, -12.1, 1.8],
  [11, 10.71, 5.05, -15.07, 5.05],
  [17, 14.03, 8.12, -17.6, 8.12],
  [25, 18.22, 11.78, -20.83, 12.37],
  [34, 22.42, 15.82, -23.98, 18.46],
  [45, 27.12, 20.4, -27.42, 26.67],
  [56, 31.36, 24.32, -30.51, 34.02],
  [68, 35.36, 27.64, -33.38, 40.94],
  [82, 39.34, 30.55, -36.1, 47.14],
  [100, 43.12, 32.23, -38.31, 52.08],
  [120, 45.72, 32.88, -39.58, 53.77],
  [141, 46.85, 33, -39.96, 53.25],
  [162, 47, 33, -40, 52.3],
  [219, 47, 33, -40, 48.6],
  [292, 47, 33, -40, 44.2],
  [358, 47, 33, -40, 40.2],
  [430, 47, 32.9, -39.7, 36.6],
  [500, 47, 32.8, -39.1, 33.8],
  [562, 46.9, 32.7, -38.1, 32.7],
  [635, 46.6, 32.5, -36.5, 32.5],
  [700, 46.1, 32.2, -34.7, 32.2],
  [760, 45.3, 32.1, -32.3, 32.1],
  [802, 42.4, 32, -29.2, 32],
  [862, 33.6, 31.9, -15.5, 31.9],
  [895, 24.6, 33.3, -4.1, 33.3],
  [922, 17, 36, 2, 36],
]
// Interpolate the forebody by natural cubic splines in sqrt(s) to keep a
// continuous curvature across the windscreen and a finite nose radius.
const fore = profile.filter((r) => r[0] <= 219)
const x = fore.map((r) => sqrt(r[0]))
const curves = [1, 2, 3, 4].map((k) => {
  const y = fore.map((r) => r[k]),
    n = y.length,
    second = new Array(n).fill(0),
    rhs = second.slice()
  for (let i = 1; i < n - 1; i++) {
    const a = x[i] - x[i - 1],
      b = x[i + 1] - x[i]
    const divisor = 2 * (a + b) - a * second[i - 1]
    second[i] = b / divisor
    rhs[i] = (6 * ((y[i + 1] - y[i]) / b - (y[i] - y[i - 1]) / a) - a * rhs[i - 1]) / divisor
  }
  for (let i = n - 2; i > 0; i--) second[i] = rhs[i] - second[i] * second[i + 1]
  return { y, second }
})
export function dims(s) {
  s = clamp(s, 0, 922)
  if (s < 162) {
    const z = Math.sqrt(s)
    let j = 0
    while (z > x[j + 1]) j++
    const delta = x[j + 1] - x[j],
      a = (x[j + 1] - z) / delta,
      b = 1 - a
    return curves.map(
      ({ y, second }) =>
        a * y[j] +
        b * y[j + 1] +
        ((delta * delta) / 6) * ((a * a * a - a) * second[j] + (b * b * b - b) * second[j + 1])
    )
  }
  let i = 0
  while (profile[i + 1][0] < s) i++
  const a = profile[i],
    b = profile[i + 1],
    prev = profile[Math.max(0, i - 1)],
    next = profile[Math.min(i + 2, profile.length - 1)]
  const d = b[0] - a[0],
    t = (s - a[0]) / d
  return [1, 2, 3, 4].map((k) => {
    const m = (b[k] - prev[k]) / (b[0] - prev[0]),
      n = (next[k] - a[k]) / (next[0] - a[0])
    return mix(a[k], b[k], t * t * (3 - 2 * t)) + d * t * (1 - t) * ((1 - t) * m - t * n)
  })
}
function skin(s, a) {
  const [width, deck, keel, crown] = dims(s)
  const u = (a * PI) / 142,
    k = Math.max(0, cos(u))
  const y =
    0.5 * (deck + keel + (deck - keel) * cos(u)) +
    (crown - deck) * Math.pow(k, 2.02 + 2.48 * T.MathUtils.smoothstep(s, 132, 219))
  return v(500 - s, y, width * sin(u)).multiplyScalar(0.01)
}
function normal(s, a) {
  return skin(s + 0.12, a)
    .sub(skin(s - 0.12, a))
    .cross(skin(s, a + 0.1).sub(skin(s, a - 0.1)))
    .normalize()
}
function point(s, a, d = 0) {
  return d ? skin(s, a).addScaledVector(normal(s, a), d * 0.01) : skin(s, a)
}
function grid(n, m, sample, mat, name, parent, skip) {
  const pos = [],
    uv = [],
    idx = [],
    colors = []
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const [p, u, w, ao] = sample(i / n, j / m, i, j)
      pos.push(...p.toArray())
      uv.push(u, w)
      if (ao != null) colors.push(ao, ao, ao)
      const a = (m + 1) * i + j,
        b = a + m + 1
      if (i < n && j < m && !skip?.(i, j)) idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (colors.length) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, mat)
  mesh.name = name
  parent.add(mesh)
  return mesh
}
export function finishShell(model, materials) {
  const { exterior } = model
  const { body, glass } = materials
  const mat = (name, color, metalness, roughness) =>
    new T.MeshStandardMaterial({ name, color, metalness, roughness })
  const rubber = mat('Weather seal', 0x11141a, 0.08, 0.56)
  const edge = mat('Anodised window bead', 0x414956, 0.76, 0.29)
  const black = mat('Recesses', 0x070b0e, 0.05, 0.78)
  const metal = mat('Brushed nickel', 0xb6af9f, 0.72, 0.38)
  const vents = mat('Cooling louvres', 0x343b40, 0.57, 0.38)
  const tiny = mat('Retaining ring', 0xd89a45, 0.65, 0.3)
  const details = new T.Group()
  details.name = 'Canopy, fasteners and cooling'
  const layers = new Map()
  function put(g, material) {
    if (!layers.has(material)) layers.set(material, [])
    g.deleteAttribute('uv')
    layers.get(material).push(g.index ? g.toNonIndexed() : g)
  }
  // Reconstruct the technical and rib views on the same surface as the paint.
  model.lines = model.lines.filter((l) => !['body', 'glass'].includes(l.kind))
  const wireStations = [
    137, 152, 159, 169, 219, 276, 310, 358, 388, 430, 500, 562, 621, 700, 760, 802, 862, 895, 922,
  ]
  model.body = wireStations
    .map((s) => Array.from({ length: 48 }, (_, j) => skin(s, (j / 48) * 284 - 142)))
    .reverse()
  // The entire forward loft is transparent up to the swept join ring.
  const format = (u, w) => {
    const [s, a] = stationPoint(u, w),
      t = Math.abs(a)
    const root =
      Math.exp(-Math.pow((t - 75) / 17, 2)) *
      T.MathUtils.smoothstep(s, 385, 435) *
      (1 - T.MathUtils.smoothstep(s, 562, 621))
    const fin =
      Math.exp(-Math.pow((t - 34) / 14, 2)) *
      T.MathUtils.smoothstep(s, 721, 758) *
      (1 - T.MathUtils.smoothstep(s, 848, 896))
    return [skin(s, a), s / 922, 0.5 - a / 284, 1 - 0.58 * root - 0.56 * fin]
  }
  const U = [
    [1, 2, 46],
    [2, 3, 196],
  ]
    .flatMap(([a, b, n]) => Array.from({ length: n }, (_, i) => mix(a, b, i / n)))
    .concat(3)
  const W = Array.from({ length: 161 }, (_, k) => (k - 80) / 40)
  const shell = grid(
    U.length - 1,
    W.length - 1,
    (_, __, i, j) => format(U[i], W[j]),
    body,
    'MCbrian 01 · clear-coated fuselage',
    exterior
  )
  const g = shell.geometry,
    norms = g.attributes.normal
  for (let i = 0; i < U.length; i++)
    for (let j = 0; j < W.length; j++) {
      if (i > 48 && j > 0 && j < 160) continue
      const [s, a] = stationPoint(U[i], W[j])
      const d = normal(s, a)
      norms.setXYZ(i * 161 + j, d.x, d.y, d.z)
    }
  for (const i of [0, 16, 31, 46, 61, 74, 89, 108, 131, 146, 161, 178, 193, 216, 231, 242])
    model.lines.push({ kind: 'body', pts: W.map((w) => format(U[i], w)[0]) })
  for (let j = 0; j < 160; j += 10)
    model.lines.push({ kind: 'body', pts: U.map((u) => format(u, W[j])[0]) })
  put(new T.CircleGeometry(0.17, 64).rotateY(-PI / 2).translate(-4.22, 0.19, 0), edge)
  exterior.add(details)
  function tube(path, r, material, closed = false, n = 7) {
    const rail = new T.CatmullRomCurve3(path, closed)
    put(new T.TubeGeometry(rail, Math.max(6, path.length * 2), r * 0.01, n, closed), material)
  }
  const { visor, interior } = cockpit({ details, model, skin, normal, point, grid, glass, dims })
  function screw(s, a, scale = 1) {
    const p = point(s, a),
      orient = new T.Quaternion().setFromUnitVectors(yAxis, normal(s, a))
    for (const [r, b, h, offset, n, m] of [
      [2.4, 2.42, 0.25, 0.01, 20, rubber],
      [1.78, 2.05, 0.53, 0.3, 18, metal],
      [0.94, 0.94, 0.08, 0.57, 6, black],
    ]) {
      const geo = new T.CylinderGeometry(r * 0.01, b * 0.01, h * 0.01, n)
      geo
        .translate(0, offset * 0.01, 0)
        .scale(scale, scale, scale)
        .applyQuaternion(orient)
      geo.translate(p.x, p.y, p.z)
      put(geo, m)
    }
  }
  for (const side of [1, -1]) {
    for (const [s, a] of [
      [169, 32],
      [286, 32],
      [407, 26],
      [547, 22],
    ]) {
      const end = { 169: 276, 286: 388, 407: 504, 547: 617 }[s]
      for (const x of [s + 8, end - 8]) screw(x, side * (a - 6), 0.86)
    }

    for (const a of [18, 95]) screw(894, side * a, 0.65)
    // Aft-facing louvre slots on the side cheeks above the processor.
    for (let i = 0; i < 6; i++) {
      const at = 337 + i * 8
      const path = (a, b, d) =>
        Array.from({ length: 10 }, (_, j) => {
          const f = j / 9
          return point(at + 7 * f, side * mix(a, b, f), d)
        })
      tube(path(43, 65 - i * 0.85, 0.12), 1.94, black)
      tube(
        path(43, 65 - i * 0.85, 1.56).map((p) => p.addScaledVector(xAxis, 0.009)),
        0.93,
        vents
      )
    }
    for (let i = 0; i < 4; i++) {
      const path = Array.from({ length: 10 }, (_, j) =>
        point(488 + 9 * i + j * 0.6, side * (105 + 2 * j), 0.16)
      )
      tube(path, 1.78, black)
      tube(
        path.map((p) => p.addScaledVector(xAxis, 0.011).addScaledVector(yAxis, -0.011)),
        0.98,
        vents
      )
    }
  }
  for (const [s, material, r] of [
    [163, rubber, 0.25],
    [621, rubber, 0.37],
    [877, tiny, 0.8],
    [916.5, edge, 0.85],
    [919, black, 0.9],
  ]) {
    tube(
      Array.from({ length: 88 }, (_, i) => point(s, (i * 284) / 88 - 142, 0.025)),
      r,
      material,
      true
    )
  }
  for (const [mat, items] of layers) {
    const mesh = new T.Mesh(mergeGeometries(items), mat)
    mesh.name = mat.name
    details.add(mesh)
    items.forEach((g) => g.dispose())
  }
  return { shell, details, visor, interior }
}
