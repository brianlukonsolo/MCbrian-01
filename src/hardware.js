import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// The servo output stations match internals.js. Work in millimetres until
// combining the static parts. Horns show the nominal neutral installation.
export function addHardware(model, spec, section) {
  const vec = (...p) => new T.Vector3(...p)
  const at = (station, y, z) => vec(500 - station, y, z)
  const plus = (p, v, x) => p.clone().addScaledVector(v, x)
  const up = vec(0, 1, 0)
  const root = new T.Group()
  root.name = 'Control hardware'
  const finish = (name, color, metalness, roughness) =>
    new T.MeshStandardMaterial({ name, color, metalness, roughness })
  const composite = finish('Satin graphite covers', 0x333c43, 0.21, 0.39)
  const rubber = finish('Hatch seals and pivot inserts', 0x0c1116, 0.06, 0.64)
  const dark = finish('Black anodised fittings', 0x20262e, 0.56, 0.33)
  const alloy = finish('Brushed titanium hardware', 0xb4b9bc, 0.81, 0.31)
  const gold = finish('Amber anodised collars', 0xd9882c, 0.63, 0.3)
  const surfaces = new Map(),
    links = new Map()
  function add(batch, m, g) {
    if (!batch.has(m)) batch.set(m, [])
    batch.get(m).push(g.index ? g : mergeVertices(g))
  }
  function group(batch, name) {
    const part = new T.Group()
    part.name = name
    for (const [mat, geos] of batch) {
      const geo = mergeGeometries(geos)
      geo.scale(0.01, 0.01, 0.01)
      const mesh = new T.Mesh(geo, mat)
      mesh.name = name + ' · ' + mat.name
      mesh.castShadow = mesh.receiveShadow = true
      part.add(mesh)
      geos.forEach((g) => g.dispose())
    }
    root.add(part)
  }
  function sleeve(batch, m, axis, p, start, end, r0, r1 = r0, n = 14) {
    const g = new T.CylinderGeometry(r1, r0, end - start, n)
    const center = plus(p, axis, (start + end) / 2)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis))
    add(batch, m, g.translate(center.x, center.y, center.z))
  }
  function screw(batch, p, n, r) {
    sleeve(batch, rubber, n, p, -0.29, 0.065, r * 1.14)
    sleeve(batch, alloy, n, p, 0.05, 0.2, r, r * 0.84)
    sleeve(batch, rubber, n, p, 0.19, 0.224, r * 0.46, r * 0.43, 6)
  }
  function plate(m, p, forward, normal, outline, thickness) {
    const local = new T.Matrix4().makeBasis(forward, normal, vec().crossVectors(forward, normal))
    const path = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
    const g = new T.ExtrudeGeometry(path, {
      depth: thickness - 0.2,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 1,
      curveSegments: 3,
    })
    g.translate(0, 0, -thickness / 2 + 0.1)
    add(links, m, g.applyMatrix4(local.setPosition(p)))
  }

  // Sample the actual cambered skin at each hatch vertex rather than laying
  // a flat plate across the airfoil. The chamfered lip stands half a mm proud.
  function wingSkin(x, z) {
    const s = section(spec, false, Math.sign(z), (Math.abs(z) * 2) / spec.span)
    const u = (s.point(0).x * 100 - x) / s.chord
    return s.point(u + (s.point(u, 1).x * 100 - x) / s.chord, 1).y * 100
  }
  function cover(side) {
    const cx = 500 - 482.5,
      cz = side * 444
    function shell(mat, halfLength, halfWidth, radius, height) {
      const g = new T.BoxGeometry(2, 2, 2, 14, 2, 14)
      const pos = g.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i),
          inset = y === 1 ? 0.17 : 0
        const x = pos.getX(i) * (halfLength - inset),
          z = pos.getZ(i) * (halfWidth - inset)
        const dx = Math.max(0, Math.abs(x) - halfLength + radius)
        const dz = Math.max(0, Math.abs(z) - halfWidth + radius)
        const clip = 1 - (radius - inset) / Math.max(radius - inset, Math.hypot(dx, dz))
        const a = cx + x - clip * Math.sign(x) * dx
        const b = cz + z - clip * Math.sign(z) * dz
        pos.setXYZ(i, a, wingSkin(a, b) + (y < 0 ? -0.38 : height + (y === 0 ? -0.13 : 0)), b)
      }
      g.computeVertexNormals()
      add(surfaces, mat, g)
    }
    shell(rubber, 17.7, 17.3, 5, 0.21)
    shell(composite, 17.05, 16.65, 4.45, 0.55)
    for (const x of [cx - 13.4, cx + 13.4])
      for (const z of [cz - 13, cz + 13]) {
        const normal = vec(
          wingSkin(x - 1, z) - wingSkin(x + 1, z),
          2,
          wingSkin(x, z - 1) - wingSkin(x, z + 1)
        ).normalize()
        screw(surfaces, vec(x, wingSkin(x, z) + 0.55, z), normal, 1.18)
      }
    const boss = at(489, wingSkin(11, cz), cz)
    sleeve(surfaces, rubber, up, boss, 0.06, 0.99, 4.65, 4.27, 24)
    sleeve(surfaces, dark, up, boss, 0.98, 1.3, 4.13, 3.75, 24)
    sleeve(surfaces, gold, up, boss, 1.29, 1.48, 3.04, 2.99, 24)
  }

  function hinges(tail, side) {
    const chord = tail ? 0.7 : 0.75
    const points = tail ? [0.175, 0.54, 0.925] : [0.663, 0.79, 0.916]
    const center = (f) => section(spec, tail, side, f).point(chord).multiplyScalar(100)
    for (const f of points) {
      const p = center(f),
        axis = center(f + 0.01)
          .sub(center(f - 0.01))
          .normalize()
      sleeve(surfaces, alloy, axis, p, -5.1, 5.1, 0.65)
      for (const i of [-1, 0, 1])
        sleeve(surfaces, i ? dark : composite, axis, p, 3.2 * i - 1.48, 3.2 * i + 1.48, 1.14)
    }
  }

  // Both servo output arms turn about Y. A ball stud is fitted on the
  // outer hole. The opposite end of each rod terminates in a fork joint.
  function crank(tail, side) {
    const hub = tail ? at(599, 9, 20 * side) : at(489, 31, 444 * side)
    const span = vec(0, 0, side),
      reach = tail ? 10 : 9
    const tip = plus(hub, span, reach)
    sleeve(links, dark, up, hub, -1.04, 1.22, 3.41, 3.22, 20)
    sleeve(links, gold, up, hub, 1.21, 1.42, 2.28, 2.21, 20)
    screw(links, plus(hub, up, 1.42), up, 1.48)
    // A stamped flat arm leaves room for the raised hub screw.
    const transverse = vec().crossVectors(up, span)
    plate(
      dark,
      hub,
      span,
      transverse,
      [
        [0.85, -2.44],
        [reach, -1.54],
        [reach, 1.54],
        [0.85, 2.44],
      ],
      1.66
    )
    for (const d of [4.4, 6.05]) {
      const p = plus(hub, span, d)
      sleeve(links, alloy, up, p, 0.82, 0.875, 0.62)
      sleeve(links, rubber, up, p, 0.87, 0.91, 0.45)
    }
    sleeve(links, dark, up, tip, -0.94, 1.01, 1.9)
    sleeve(links, alloy, up, tip, -1.25, 3.95, 0.92)
    sleeve(links, gold, up, tip, 1.02, 1.47, 1.46)
    sleeve(links, dark, up, tip, 1.46, 3.77, 2.02)
    screw(links, plus(tip, up, 3.77), up, 1.27)
    return plus(tip, up, 2.65)
  }

  function horn(tail, side) {
    const s = section(spec, tail, side, tail ? 0.22 : 453 / (spec.span * 0.5))
    const face = tail ? -1 : 1,
      u = tail ? 0.78 : 0.82
    const p = s.point(u, face).multiplyScalar(100)
    const tangent = s
      .point(u - 0.01, face)
      .sub(s.point(u + 0.01, face))
      .normalize()
    const offset = tail ? vec(0, 19 - spec.tailZ, side * (spec.tailY - 20)).normalize() : up
    const axial = vec().crossVectors(tangent, offset).normalize()
    const normal = vec().crossVectors(axial, tangent).normalize()
    const joint = plus(s.point(tail ? 0.7 : 0.75).multiplyScalar(100), offset, tail ? 11.65 : 13.45)
    const delta = joint.clone().sub(p),
      x = delta.dot(tangent),
      y = delta.dot(normal)
    plate(
      dark,
      p,
      tangent,
      normal,
      [
        [-5, -0.47],
        [5, -0.47],
        [5, 0.57],
        [4.6, 0.88],
        [-4.6, 0.88],
        [-5, 0.57],
      ],
      6.75
    )
    plate(
      composite,
      p,
      tangent,
      normal,
      [
        [-4, 0.68],
        [4, 0.68],
        [x + 1.55, y - 0.82],
        [x + 1.6, y + 0.7],
        [x + 0.6, y + 1.59],
        [x - 0.74, y + 1.56],
        [-2.75, 3],
      ],
      1.48
    )
    for (const dz of [-2.12, 2.12]) screw(links, plus(plus(p, axial, dz), normal, 0.89), normal, 1.01)
    return { joint, axial }
  }

  function linkage(tail, side) {
    const a = crank(tail, side),
      { joint: b, axial } = horn(tail, side)
    const len = a.distanceTo(b)
    const rod = b.clone().sub(a).normalize()
    const collar = (m, start, end, r, r2 = r, n = 12) => sleeve(links, m, rod, a, start, end, r, r2, n)
    collar(dark, 1.1, 5, 1.47, 1.24)
    collar(gold, 5, 6.7, 1.33, 1.33, 6)
    collar(tail ? dark : alloy, 6.5, len - 10, tail ? 1.03 : 0.79)
    collar(alloy, len - 12, len - 9.5, 1.15)
    collar(gold, len - 10, len - 8.35, 1.52, 1.52, 6)
    collar(dark, len - 8.35, len - 4.8, 1.54, 1.79)
    const forkAcross = vec().crossVectors(axial, rod).normalize()
    const forkAlong = vec().crossVectors(forkAcross, axial).normalize()
    for (const i of [-1, 1]) {
      const p = plus(b, axial, i * 1.27)
      plate(
        dark,
        p,
        forkAlong,
        forkAcross,
        [
          [-5.36, -1.18],
          [0, -1.45],
          [0, 1.45],
          [-5.36, 1.18],
        ],
        0.9
      )
      sleeve(links, dark, axial, p, -0.54, 0.54, 1.74)
    }
    sleeve(links, alloy, axial, b, -2.59, 2.59, 0.83)
    sleeve(links, alloy, axial, b, -2.72, -2.27, 1.13)
    sleeve(links, gold, axial, b, 2.3, 2.87, 1.24, 1.24, 6)
    if (!tail) return
    // Align the exit ferrule to the actual fuselage intersection, even
    // when the cosmetic outer loft changes independently of the stations.
    const shell = model.exterior.children.find((m) => m.isMesh && /fuselage/i.test(m.name))
    const ray = new T.Raycaster(b.clone().multiplyScalar(0.01), rod.clone().negate())
    const hit = shell && ray.intersectObject(shell, false)[0]
    const exit = hit ? len - 100 * hit.distance : 60
    collar(rubber, exit - 16, exit + 10, 3.97, 2.88, 20)
    collar(dark, exit + 9.95, exit + 14.5, 2.88, 2.05, 20)
    collar(gold, exit + 14.48, exit + 15.45, 2.06, 1.93, 20)
    collar(rubber, exit + 15.45, exit + 16.1, 1.93, 1.56, 20)
  }
  for (const side of [1, -1]) {
    cover(side)
    for (const tail of [false, true]) {
      hinges(tail, side)
      linkage(tail, side)
    }
  }
  group(surfaces, 'Servo covers and hinges')
  group(links, 'Linkages')
  return root
}
