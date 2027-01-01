import * as T from 'three'

const { lerp, degToRad } = T.MathUtils

// NACA four-digit profile, including the slope of the mean camber line.
// Use a finite trailing edge so the top and bottom skins can be capped.
function foil(u, camber, thickness) {
  const p = 0.4
  const k = camber / (u < p ? p * p : (1 - p) * (1 - p))
  const mean = k * (u < p ? 2 * p * u - u * u : 1 - 2 * p + 2 * p * u - u * u)
  const theta = Math.atan(2 * k * (p - u))
  const half =
    5 *
    thickness *
    (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1015 * u * u * u * u)
  return { mean, theta, half }
}

// The plan is in mm aft of the nose. Convert to the viewer frame once,
// with normal offsets measured perpendicular to each canted tail panel.
export function section(spec, tail, side, f) {
  const lateral = tail ? lerp(20, spec.tailY, f) : (f * spec.span) / 2
  const height = tail ? lerp(19, spec.tailZ, f) : -5 + lateral * Math.tan(degToRad(spec.dihedral))
  const station = tail ? spec.tailLE + f * spec.tailSweep : spec.le + f * spec.sweep
  const chord = tail ? lerp(spec.tailRoot, spec.tailTip, f) : lerp(spec.root, spec.tip, f)
  const alpha = degToRad(tail ? spec.tailInc : spec.incidence - f * spec.washout)
  const normal = tail
    ? new T.Vector3(0, spec.tailY - 20, -side * (spec.tailZ - 19)).normalize()
    : new T.Vector3(0, 1, 0)
  const le = new T.Vector3(500 - station, height, side * lateral).multiplyScalar(0.01)
  const aft = normal.clone().multiplyScalar(-Math.sin(alpha))
  aft.x = -Math.cos(alpha)
  const up = normal.clone().multiplyScalar(Math.cos(alpha))
  up.x = -Math.sin(alpha)
  function point(u, face = 0) {
    const { mean, theta, half } = foil(u, tail ? 0 : spec.camber, tail ? 0.09 : spec.thickness)
    return le
      .clone()
      .addScaledVector(aft, 0.01 * chord * (u - face * half * Math.sin(theta)))
      .addScaledVector(up, 0.01 * chord * (mean + face * half * Math.cos(theta)))
  }
  return { point, chord }
}

// A single closed skin per fixed panel. The spanwise notch for the moving
// surface is part of the mesh, with no duplicate internal end caps.
function fixedPanel(name, kind, rows, cut, first, last, side, material, trace) {
  const pos = [],
    uv = [],
    indices = []
  const vertex = (p) => {
    pos.push(p.x, p.y, p.z)
    uv.push(p.z / 3.5, (p.x + p.y * 0.2) / 1.7)
    return pos.length / 3 - 1
  }
  function quad(a, b, c, d, reverse = false) {
    if (reverse !== side < 0) [b, d] = [d, b]
    if (a !== b && b !== c) indices.push(a, b, c)
    if (c !== d && d !== a) indices.push(a, c, d)
  }
  function cap(row, from, to, reverse) {
    for (let i = from; i < to; i++) {
      const a = vertex(row.top[i]),
        b = vertex(row.top[i + 1]),
        c = vertex(row.bottom[i + 1])
      quad(a, b, c, i === 0 ? a : vertex(row.bottom[i]), reverse)
    }
  }
  const end = rows[0].top.length - 1
  const skin = rows.map(({ top, bottom }, j) => {
    const limit = j > first && j < last ? cut : end
    const upper = top.slice(0, limit + 1),
      lower = bottom.slice(0, limit + 1)
    trace(kind, [...upper, ...lower.slice(1).reverse()], true)
    const a = upper.map(vertex),
      b = lower.map((p, i) => (i ? vertex(p) : a[0]))
    return { a, b }
  })
  for (let j = 0; j < rows.length - 1; j++) {
    const limit = j >= first && j < last ? cut : end
    const { a, b } = skin[j],
      { a: c, b: d } = skin[j + 1]
    for (let i = 0; i < limit; i++) {
      quad(a[i], a[i + 1], c[i + 1], c[i])
      quad(b[i], b[i + 1], d[i + 1], d[i], true)
    }
    const p = rows[j],
      q = rows[j + 1]
    quad(vertex(p.top[limit]), vertex(p.bottom[limit]), vertex(q.bottom[limit]), vertex(q.top[limit]))
  }
  cap(rows[0], 0, end, true)
  cap(rows.at(-1), 0, end, false)
  cap(rows[first], cut, end, false)
  cap(rows[last], cut, end, true)
  for (const i of [0, 4, 8, 12, 15, cut]) {
    trace(
      kind,
      rows.map((row) => row.top[i])
    )
    if (i)
      trace(
        kind,
        rows.map((row) => row.bottom[i])
      )
  }
  for (const part of [rows.slice(0, first + 1), rows.slice(last)]) {
    trace(
      kind,
      part.map((row) => row.top[end])
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, material)
  mesh.name = name
  return mesh
}

// Positive angles move the trailing edge down on both sides. The hinge
// is a straight line through the two end sections of each moving panel.
export function addSurfaces({ loft, trace, exterior }, spec) {
  const controls = []
  const controlMaterial = new T.MeshStandardMaterial({
    name: 'Teal control surfaces',
    color: 0x137e8c,
    roughness: 0.38,
    metalness: 0.22,
  })
  for (const side of [1, -1])
    for (const tail of [false, true]) {
      const prefix = side > 0 ? 'Starboard ' : 'Port '
      const kind = tail ? 'fin' : 'wing'
      const control = tail ? 'ruddervator' : 'aileron'
      const hinge = tail ? 0.7 : 0.75
      const from = tail ? 0.15 : 0.65,
        to = tail ? 0.95 : 0.93
      const distance = tail ? Math.hypot(spec.tailY - 20, spec.tailZ - 19) : spec.span / 2
      const seam = 1.25 / distance
      const at = (f) => section(spec, tail, side, f)
      const moving = Array.from({ length: 6 }, (_, i) => at(lerp(from, to, i / 5)))
      const pivot = moving[0].point(hinge)
      const axis = moving.at(-1).point(hinge).sub(pivot).normalize().multiplyScalar(side)
      // Bevel the nose of the control surface for clearance in both directions.
      const panels = moving.map(({ point }) => {
        const t = [0.025, 0.05, 0.1, 0.16, 0.22, 1 - hinge].map((d) => hinge + d)
        return [point(hinge), ...t.map((u) => point(u, 1)), ...t.reverse().map((u) => point(u, -1))]
      })
      loft(prefix + control, kind, panels, { axis: 'z', rails: [0, 1, 4, 6, 7, 10, 12], crease: 55 })
      const mesh = exterior.children.at(-1)
      const material = mesh.material
      mesh.material = controlMaterial
      mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z)
      mesh.position.copy(pivot)
      mesh.userData.hingeAxis = axis.toArray()
      controls.push({
        mesh,
        side,
        kind: control,
        setAngle(degrees) {
          mesh.quaternion.setFromAxisAngle(axis, degToRad(degrees))
        },
      })

      const spans = tail
        ? [0, 0.075, from - seam, 0.3, 0.45, 0.6, 0.75, 0.88, to + seam, 1]
        : [0, 0.07, 0.15, 0.23, 0.31, 0.39, 0.47, 0.55, from - seam, 0.72, 0.79, 0.86, to + seam, 1]
      const front = [
        0, 0.001, 0.004, 0.009, 0.016, 0.025, 0.04, 0.06, 0.09, 0.13, 0.18, 0.24, 0.31, 0.39, 0.47,
        0.55, 0.62,
      ]
      const rows = spans.map((f) => {
        const { point, chord } = at(f)
        const u = [...front, hinge - 0.85 / chord, hinge + 0.035, hinge + 0.1, hinge + 0.17, 1]
        return { top: u.map((x) => point(x, 1)), bottom: u.map((x) => point(x, -1)) }
      })
      const name = prefix + (tail ? 'V-tail' : 'wing')
      exterior.add(
        fixedPanel(
          name,
          kind,
          rows,
          front.length,
          spans.indexOf(from - seam),
          spans.indexOf(to + seam),
          side,
          material,
          trace
        )
      )
    }
  return { controls, controlMaterial }
}
