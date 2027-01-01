import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Detail study, not an internal drawing of a particular motor. Positive x
// points towards the aircraft nose, dimensions here are mm from the rotor.
const tau = Math.PI * 2
const vec = (x, y, z) => new T.Vector3(x, y, z)
const polar = (x, r, t) => [x, r * Math.cos(t), r * Math.sin(t)]
function hardware(parent, origin) {
  const batches = new Map()
  const put = (mat, g) => {
    g.deleteAttribute('uv')
    if (!batches.has(mat)) batches.set(mat, [])
    batches
      .get(mat)
      .push(g.index ? g : g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)))
  }
  function complete() {
    for (const [material, parts] of batches) {
      const geometry = mergeGeometries(parts).scale(0.01, 0.01, 0.01)
      const part = new T.Mesh(geometry, material)
      part.name = (origin ? 'Mount · ' : 'Drive · ') + material.name
      part.userData.detail = true
      if (origin) part.position.copy(origin)
      parent.add(part)
      parts.forEach((p) => p.dispose())
    }
  }
  // Independent face strips keep the radial machining edges crisp.
  function collar(mat, section, segments = 48) {
    const verts = [],
      idx = [],
      normal = []
    for (let j = 0; j < section.length; j++) {
      const a = section[j],
        b = section[(j + 1) % section.length]
      const dx = b[0] - a[0],
        dr = b[1] - a[1],
        length = Math.hypot(dx, dr)
      for (let i = 0; i <= segments; i++) {
        const angle = (tau * i) / segments,
          n = verts.length / 3
        const norm = polar(-dr / length, dx / length, angle)
        verts.push(...polar(...a, angle), ...polar(...b, angle))
        normal.push(...norm, ...norm)
        if (i) idx.push(n - 2, n, n - 1, n - 1, n, n + 1)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    put(mat, g.setIndex(idx))
  }
  function cylinder(mat, x, r, a, diameter, depth, n = 12) {
    const g = new T.CylinderGeometry(diameter / 2, diameter / 2, depth, n)
    g.rotateX(a).translate(...polar(x, r, a))
    put(mat, g)
  }
  return { put, collar, cylinder, complete }
}

// Interlocking teardrop spokes are milled through to the windings. Form
// their face as a shallow cone, keeping a small radius on each cut edge.
function bellSpoke() {
  const path = new T.Shape()
  path.moveTo(5.4, -1.95)
  path.bezierCurveTo(8, -1.3, 10.7, -0.55, 13.35, -1.85)
  path.lineTo(13.15, 4.25)
  path.bezierCurveTo(10.8, 1.95, 8.6, 1.3, 5.4, 1.88)
  path.closePath()
  const g = new T.ExtrudeGeometry(path, {
    curveSegments: 6,
    depth: 1.18,
    bevelSegments: 2,
    bevelSize: 0.17,
    bevelThickness: 0.17,
  })
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getX(i),
      z = p.getY(i)
    p.setXYZ(i, 24.42 + 0.347 * (Math.hypot(y, z) - 6) + p.getZ(i), y, z)
  }
  g.computeVertexNormals()
  return g
}

// Condensed, single-line industrial lettering. All markings are small
// meshes that follow the cylinder, so the glTF has no font dependencies.
function engrave(rotating, ink, gold) {
  const glyphs = {
    0: [[0, 0, 0, 4, 2, 4, 2, 0, 0, 0]],
    1: [
      [0.28, 3.12, 1.32, 4, 1.32, 0],
      [0.34, 0, 2, 0],
    ],
    2: [[0, 4, 2, 4, 2, 2, 0, 2, 0, 0, 2, 0]],
    3: [
      [0, 4, 2, 4, 2, 0, 0, 0],
      [0.42, 2, 2, 2],
    ],
    5: [[2, 4, 0, 4, 0, 2, 2, 2, 2, 0, 0, 0]],
    6: [[2, 4, 0, 4, 0, 0, 2, 0, 2, 2, 0, 2]],
    9: [[0, 0, 2, 0, 2, 4, 0, 4, 0, 2, 2, 2]],
    K: [
      [0, 0, 0, 4],
      [2, 4, 0, 2, 2, 0],
    ],
    V: [[0, 4, 1, 0, 2, 4]],
    '/': [[0, 0, 2, 4]],
  }
  for (const side of [-1, 1]) {
    const label = '2305 / 1960 KV'
    for (const [j, c] of [...label].entries())
      for (const stroke of glyphs[c] || []) {
        for (let i = 0; i < stroke.length - 2; i += 2) {
          const direction = new T.Vector2(stroke[i + 2] - stroke[i], stroke[i + 3] - stroke[i + 1])
          const middle = direction
            .clone()
            .multiplyScalar(0.5)
            .add(new T.Vector2(stroke[i], stroke[i + 1]))
          const angle =
            (side * Math.PI) / 2 +
            (((j - (label.length - 1) / 2) * 3.24 + middle.x - 1) * 0.854) / 14.55
          const g = new T.BoxGeometry(0.851 * direction.length() + 0.12, 0.085, 0.325)
          g.rotateY(direction.angle() - Math.PI / 2).rotateX(angle)
          g.translate(...polar(34.05 + 0.854 * (middle.y - 2), 14.552, angle))
          rotating.put(c === '/' ? gold : ink, g)
        }
      }
  }
}

export function finishDrive(assembly, rotor, { gunmetal, silver, copper, amber, basalt }) {
  const fixed = hardware(assembly, rotor.position),
    moving = hardware(rotor)
  const black = new T.MeshStandardMaterial({
    name: 'Dark phosphate coating',
    color: 0x101318,
    metalness: 0.25,
    roughness: 0.57,
  })
  const vinyl = new T.MeshStandardMaterial({
    name: 'Ceramic motor print',
    color: 0xe5e7e3,
    metalness: 0.15,
    roughness: 0.44,
  })
  // Open front lip, contrasting lathe cuts, rear witness marks and flywheel.
  moving.collar(gunmetal, [
    [26.62, 13.1],
    [26.62, 13.91],
    [27.08, 14.48],
    [29.9, 14.48],
    [30.2, 14.3],
    [30.2, 12.83],
    [26.94, 12.83],
  ])
  moving.collar(silver, [
    [26.73, 14.02],
    [27.1, 14.54],
    [27.43, 14.54],
    [27.43, 14.31],
  ])
  moving.collar(amber, [
    [28.2, 14.39],
    [28.2, 14.52],
    [29.6, 14.52],
    [29.6, 14.39],
  ])
  moving.collar(
    silver,
    [
      [37.84, 14.34],
      [37.84, 14.55],
      [38.1, 14.48],
      [38.1, 14.33],
    ],
    40
  )
  moving.collar(
    silver,
    [
      [23.42, 2.3],
      [23.42, 4.3],
      [23.69, 4.6],
      [23.95, 4.6],
      [23.95, 2.3],
    ],
    32
  )
  moving.collar(
    black,
    [
      [23.29, 2],
      [23.29, 3.49],
      [23.46, 3.6],
      [23.56, 2],
    ],
    32
  )
  const spoke = bellSpoke()
  for (let i = 0; i < 6; i++) moving.put(gunmetal, spoke.clone().rotateX((i * tau) / 6))
  engrave(moving, vinyl, amber)
  // Twelve copper coils. The axial ends are visible inside both air gaps.
  const coil = new T.CatmullRomCurve3(
    [
      [26.95, 0, -1.26],
      [26.95, 0, 1.26],
      [27.8, 0, 1.72],
      [39.6, 0, 1.72],
      [40.62, 0, 1.26],
      [40.62, 0, -1.26],
      [39.6, 0, -1.72],
      [27.8, 0, -1.72],
    ].map((p) => vec(...p)),
    true,
    'catmullrom',
    0.14
  )
  const turn = new T.TubeGeometry(coil, 20, 0.416, 6, true)
  for (let i = 0; i < 12; i++) {
    const a = (tau * (i + 0.5)) / 12
    for (let j = 0; j < 6; j++) {
      fixed.put(
        copper,
        turn
          .clone()
          .translate(0, 7.88 + j * 0.88, 0)
          .rotateX(a)
      )
    }
    fixed.put(black, new T.BoxGeometry(13.4, 5.65, 2.28).translate(33.95, 9.77, 0).rotateX(a))
  }
  // Recessed housing and slotted skirt. The flutes leave the dark core
  // visible in the gaps between them.
  fixed.collar(black, [
    [46.16, 12.3],
    [46.16, 13.38],
    [51.44, 13.38],
    [51.44, 12.3],
  ])
  fixed.collar(
    basalt,
    [
      [42.32, 14.2],
      [42.32, 14.45],
      [44.5, 14.45],
      [44.5, 14.2],
    ],
    40
  )
  fixed.collar(
    amber,
    [
      [54.99, 16.85],
      [54.99, 17.03],
      [55.85, 17.03],
      [55.85, 16.85],
    ],
    40
  )
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    const g = new T.BoxGeometry(5.42, 1.33, 3.32)
    fixed.put(gunmetal, g.rotateY(0.24).translate(48.78, 13.87, 0).rotateX(a))
    if (i % 2 === 0) {
      fixed.cylinder(black, 43.44, 14.43, a, 1.99, 0.2, 16)
      fixed.cylinder(silver, 43.44, 14.56, a, 1.65, 0.18, 16)
      fixed.cylinder(black, 43.44, 14.64, a, 0.9, 0.08, 6)
      fixed.cylinder(black, 56.91, 16.96, a, 1.82, 0.22, 16)
      fixed.cylinder(silver, 56.91, 17.1, a, 1.49, 0.17, 16)
      fixed.cylinder(black, 56.91, 17.2, a, 0.78, 0.08, 6)
    }
  }
  // Collet lock ring, relief slots, shaft thread and two machined pinstripes.
  moving.collar(
    basalt,
    [
      [7.68, 4.26],
      [7.68, 4.61],
      [10.82, 4.61],
      [10.82, 4.26],
    ],
    32
  )
  for (let i = 0; i < 18; i++) {
    moving.put(
      silver,
      new T.BoxGeometry(3.22, 0.37, 0.53).translate(9.25, 4.6, 0).rotateX((tau * i) / 18)
    )
  }
  for (let i = 0; i < 4; i++) {
    const a = (tau * i) / 4
    moving.put(black, new T.BoxGeometry(4.78, 0.19, 0.36).translate(13.48, 4.47, 0).rotateX(a))
  }
  const thread = []
  for (let i = 0; i <= 144; i++) thread.push(vec(...polar(17.08 + i * 0.039, 2.018, (i * tau) / 16)))
  moving.put(silver, new T.TubeGeometry(new T.CatmullRomCurve3(thread), 144, 0.132, 5, false))
  moving.collar(amber, [
    [-8.18, 5.06],
    [-8.18, 5.27],
    [-7.23, 5.52],
    [-7.23, 5.22],
  ])
  moving.collar(silver, [
    [-6.68, 5.42],
    [-6.68, 5.68],
    [-6.39, 5.74],
    [-6.39, 5.52],
  ])
  moving.complete()
  fixed.complete()
}
