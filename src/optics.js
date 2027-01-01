import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Camera and hollow-bearing tilt mount. Build the original optical cartridge
// in its tooling frame (mm, centreline height 21), then centre both assemblies
// on the new transverse pivot at station 87, height 4. +X is forward.
export function optics() {
  const root = new T.Group()
  root.name = 'FPV camera · optical bay'
  const tilt = new T.Group(),
    carrier = new T.Group()
  tilt.name = 'Camera tilt'
  carrier.name = 'Twin side yokes'
  tilt.position.set(4.13, 0.04, 0)
  carrier.position.copy(tilt.position)
  tilt.userData = { axis: [0, 0, 1], forwardDegrees: 0, downDegrees: -90 }
  root.add(tilt, carrier)
  const groups = new Map(),
    tau = Math.PI * 2
  const xyz = (s, y, z) => [500 - s, y, z]
  const polar = (s, r, a) => xyz(s, 21 + Math.cos(a) * r, Math.sin(a) * r)
  const paint = (name, color, metalness, roughness) =>
    new T.MeshStandardMaterial({ name, color, metalness, roughness })
  const black = paint('Light traps', 0x090d13, 0.14, 0.63)
  const grip = paint('Lens ring · milled ribs', 0x343a42, 0.65, 0.38)
  const satin = paint('Camera · satin hard anodising', 0x232932, 0.63, 0.32)
  const body = paint('Camera · graphite body', 0x3c444c, 0.48, 0.41)
  const yoke = paint('Titanium cradle', 0x657079, 0.72, 0.4)
  const steel = paint('Turned aluminium', 0xd5dde3, 0.88, 0.26)
  const bronze = paint('Warm brass · focus index', 0xe5a353, 0.76, 0.29)
  const ink = paint('Etched focus scale', 0xe1decd, 0.2, 0.42)
  const copper = paint('Drive winding', 0xbb602f, 0.66, 0.33)
  const loom = paint('Braided gimbal leads', 0x19272d, 0.17, 0.64)
  const glass = new T.MeshPhysicalMaterial({
    name: 'Sapphire objective · anti-reflection coating',
    vertexColors: true,
    roughness: 0.069,
    metalness: 0.18,
    clearcoat: 0.58,
    clearcoatRoughness: 0.082,
    ior: 1.47,
    specularIntensity: 0.44,
    specularColor: 0x81caff,
  })
  const add = (mat, g) => {
    if (!groups.has(mat)) groups.set(mat, [])
    g.deleteAttribute('uv')
    groups.get(mat).push(g.index ? g : mergeVertices(g, 1e-5))
  }
  const plate = (m, s, y, z, l, h, w, r = 0) => {
    const g = r ? new RoundedBoxGeometry(l, h, w, 2, r) : new T.BoxGeometry(l, h, w)
    add(m, g.translate(...xyz(s, y, z)))
  }
  function axle(m, s, y, z, r, d, side, facets = 24, outer = r) {
    const g = new T.CylinderGeometry(outer, r, d, facets)
    if (side) g.rotateX((side * Math.PI) / 2)
    add(m, g.translate(...xyz(s, y, z)))
  }
  function bolt(s, y, z, side = 0, scale = 1) {
    const piece = (m, r, depth, offset, n, r2 = r) => {
      axle(
        m,
        s,
        y + (side ? 0 : offset * scale),
        z + side * offset * scale,
        r * scale,
        depth * scale,
        side,
        n,
        r2 * scale
      )
    }
    piece(black, 1.8, 0.26, 0.04, 20)
    piece(steel, 1.43, 0.45, 0.297, 20, 1.17)
    piece(black, 0.72, 0.06, 0.529, 6)
  }
  // Cross section of a turned part, winding from the interior rim outwards.
  // Duplicated longitudinal vertices keep conical bevels separate from flats.
  function ring(material, profile, N = 72) {
    const p = [],
      n = [],
      faces = []
    for (let k = 0; k < profile.length; k++) {
      const [s, r] = profile[k],
        [u, f] = profile[(k + 1) % profile.length]
      const d = Math.hypot(u - s, f - r)
      for (let i = 0; i <= N; i++) {
        const a = (tau * i) / N,
          t = p.length / 3
        p.push(...polar(s, r, a), ...polar(u, f, a))
        for (let j = 0; j < 2; j++)
          n.push((f - r) / d, ((u - s) * Math.cos(a)) / d, ((u - s) * Math.sin(a)) / d)
        if (i) faces.push(t - 2, t - 1, t, t, t - 1, t + 1)
      }
    }
    const geo = new T.BufferGeometry().setIndex(faces)
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
    add(material, geo)
  }

  // A convex front element, not a flat disc. Concentric tint changes stand
  // in for the iris and internal reflections even in opaque GLB viewers.
  const shades = [
    [0, 0x03070e],
    [1.8, 0x040916],
    [2.65, 0x071328],
    [2.82, 0x081522],
    [2.94, 0x28547b],
    [3.04, 0x091935],
    [3.24, 0x0b1e33],
    [3.52, 0x1c415c],
    [3.82, 0x163f6d],
    [4.04, 0x0d203b],
    [4.21, 0x0b192a],
    [4.52, 0x151c31],
    [4.84, 0x213267],
    [5.23, 0x0e274e],
    [5.35, 0x0c1c34],
    [5.52, 0x25618c],
    [5.67, 0x1f6479],
    [6.01, 0x15314d],
    [6.34, 0x14162d],
    [6.63, 0x25254c],
    [6.8, 0x091627],
    [7.24, 0x0c1c31],
    [7.46, 0x21506a],
    [7.74, 0x030716],
    [8.16, 0x030614],
  ]
  const lens = new T.BufferGeometry(),
    p = xyz(60, 21, 0),
    n = [1, 0, 0],
    colors = new T.Color(shades[0][1]).toArray(),
    ix = []
  const N = 96,
    R = 11.5
  for (let j = 1; j < shades.length; j++) {
    const [r, tint] = shades[j],
      d = Math.sqrt(R * R - r * r)
    const start = p.length / 3
    for (let i = 0; i < N; i++) {
      const a = (tau * i) / N,
        b = start + i,
        c = start + ((i + 1) % N)
      p.push(...polar(60 + R - d, r, a))
      n.push(d / R, (r / R) * Math.cos(a), (r / R) * Math.sin(a))
      const value = 0.92 + 0.36 * Math.cos(a - 0.51 * j) + 0.16 * Math.sin(a * 2 + j * 0.24)
      colors.push(...new T.Color(tint).multiplyScalar(value).toArray())
      if (j === 1) ix.push(0, b, c)
      else ix.push(b - N, b, c, c, c - N, b - N)
    }
  }
  for (const [key, arr] of Object.entries({ position: p, normal: n, color: colors }))
    lens.setAttribute(key, new T.Float32BufferAttribute(arr, 3))
  add(glass, lens.setIndex(ix))
  ring(black, [
    [63, 7.55],
    [62.16, 8.08],
    [62.16, 8.52],
    [63.18, 8.8],
    [65, 8.8],
    [65, 7.55],
  ])
  ring(grip, [
    [62, 8.26],
    [61.31, 8.89],
    [61.31, 9.87],
    [61.76, 10.27],
    [65, 10.27],
    [65, 8.26],
  ])
  ring(steel, [
    [61.31, 9.83],
    [61.31, 9.94],
    [61.6, 10.21],
    [61.72, 10.19],
  ])
  ring(satin, [
    [63.16, 10.12],
    [63.16, 10.53],
    [63.5, 10.97],
    [67.87, 10.97],
    [68.1, 10.53],
    [68.1, 10.11],
  ])
  for (let i = 0; i < 64; i++) {
    const a = (i * tau) / 64
    const knurl = new T.BoxGeometry(4.18, 0.36, 0.49)
    add(grip, knurl.rotateX(a).translate(...polar(65.65, 11.01, a)))
  }
  ring(black, [
    [64, 9],
    [64, 10.36],
    [70, 10.36],
    [70, 9],
  ])
  ring(bronze, [
    [68.34, 10.15],
    [68.34, 10.47],
    [68.47, 10.65],
    [69.03, 10.65],
    [69.21, 10.47],
    [69.21, 10.15],
  ])
  ring(body, [
    [69.45, 9],
    [69.45, 10.46],
    [69.69, 10.71],
    [73.2, 10.71],
    [73.39, 10.43],
    [73.39, 9],
  ])
  ring(black, [
    [73, 8],
    [73, 10.1],
    [78.1, 10.1],
    [78.1, 8],
  ])
  ring(satin, [
    [74.12, 9.7],
    [74.12, 10.52],
    [74.73, 11.27],
    [78.55, 11.27],
    [78.55, 9.7],
  ])
  ring(steel, [
    [74.16, 10.37],
    [74.16, 10.58],
    [74.46, 10.94],
    [74.46, 10.47],
  ])
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48
    const mark = new T.BoxGeometry(i % 4 ? 0.77 : 1.59, 0.067, i % 4 ? 0.134 : 0.21)
    add(ink, mark.rotateX(a).translate(...polar(i % 4 ? 72.54 : 72.13, 10.715, a)))
    if (i % 12 === 0)
      add(bronze, new T.BoxGeometry(2.35, 0.084, 0.55).rotateX(a).translate(...polar(76.3, 11.27, a)))
  }
  // Detachable metal faceplate, light baffle, case and heat sink.
  plate(satin, 79.06, 21, 0, 2.45, 26.6, 27.2, 1.04)
  plate(black, 80.41, 21, 0, 0.45, 25.95, 26.51, 0.21)
  plate(body, 86.8, 21, 0, 12.65, 26.24, 26.35, 1.29)
  plate(black, 93.6, 21, 0, 1.12, 25.22, 25.44, 0.42)
  plate(satin, 94.74, 21, 0, 1.53, 25.7, 25.9, 0.71)
  for (let j = -4; j <= 4; j++) {
    plate(body, 97.42, 21, j * 2.64, 4.03, 22.4, 0.9, 0.29)
    if (j > -3 && j < 3) plate(grip, 86.58, 34.31, j * 3, 8.66, 0.57, 1.32, 0.24)
  }
  for (const side of [-1, 1])
    for (const y of [10.39, 31.61]) {
      for (const [m, r, d, s, N] of [
        [black, 1.56, 0.22, 77.8, 16],
        [steel, 1.17, 0.26, 77.61, 16],
        [black, 0.61, 0.07, 77.46, 6],
      ]) {
        add(
          m,
          new T.CylinderGeometry(r, r, d, N).rotateZ(-Math.PI / 2).translate(...xyz(s, y, side * 10.95))
        )
      }
    }
  function bake(parent, prefix) {
    for (const [material, items] of groups) {
      const geometry = mergeGeometries(items)
      geometry.translate(-413, -21, 0).scale(0.01, 0.01, 0.01)
      const mesh = new T.Mesh(geometry, material)
      mesh.name = prefix + ' · ' + material.name
      parent.add(mesh)
      items.forEach((g) => g.dispose())
    }
    groups.clear()
  }
  // Revolve a section [distance from centreplane, radius] about local Z.
  // Split the section at each corner for distinct machined bevels and lands.
  function race(m, sign, section, count = 48) {
    const vertices = [],
      normals = [],
      indices = []
    for (let i = 0; i < section.length; i++) {
      const [z, r] = section[i],
        [zz, rr] = section[(i + 1) % section.length]
      const k = Math.hypot(zz - z, rr - r),
        nr = (zz - z) / k,
        nz = (sign * (r - rr)) / k
      for (let j = 0; j <= count; j++) {
        const a = (sign * j * tau) / count,
          c = Math.cos(a),
          y = Math.sin(a),
          idx = vertices.length / 3
        vertices.push(413 + r * c, 21 + r * y, sign * z, 413 + rr * c, 21 + rr * y, sign * zz)
        for (let l = 0; l < 2; l++) normals.push(nr * c, nr * y, nz)
        if (j) indices.push(idx - 2, idx, idx - 1, idx, idx + 1, idx - 1)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    add(m, g.setIndex(indices))
  }
  function raceband(m, side, z0, z1, inner, outer, bevel = 0.13) {
    race(m, side, [
      [z0, inner],
      [z0, outer - bevel],
      [z0 + bevel, outer],
      [z1 - bevel, outer],
      [z1, outer - bevel],
      [z1, inner],
    ])
  }
  // Only these flanges, the spindle and the angle pointer move with the camera.
  for (const side of [-1, 1]) {
    axle(black, 87, 21, side * 13.41, 6.31, 0.62, side, 40, 5.96)
    axle(yoke, 87, 21, side * 14.03, 5.84, 0.63, side, 40, 5.29)
    axle(bronze, 87, 21, side * 14.49, 4.5, 0.3, side, 40)
    axle(satin, 87, 21, side * 19.36, 2.73, 9.63, side, 36)
  }
  axle(black, 87, 21, 24.73, 4.32, 1.24, 1, 48, 4.03)
  axle(body, 87, 21, 25.4, 3.67, 0.35, 1, 48, 3.48)
  plate(bronze, 87, 23.79, 25.61, 0.63, 1.75, 0.14, 0.06)
  bolt(87, 21, 25.51, 1, 1.02)
  bake(tilt, 'Optics')
  for (const side of [-1, 1]) {
    // Twin cantilever arms with real through-slots. The trunnion bore stays
    // open to the encoder on the right and the drive on the left.
    const arm = new T.Shape()
    arm.moveTo(0, 8.42)
    arm.absarc(0, 0, 8.42, Math.PI / 2, -Math.PI / 2, true)
    arm.lineTo(-28.4, -4.7)
    arm.lineTo(-31.35, -4.7)
    arm.lineTo(-31.35, 6.1)
    arm.lineTo(-28.4, 6.1)
    arm.closePath()
    const bore = new T.Path()
    // Explicit rings avoid coincident vertices at the arc/line tangencies.
    bore.moveTo(4.79, 0)
    for (let i = 1; i < 48; i++)
      bore.lineTo(4.79 * Math.cos((tau * i) / 48), 4.79 * Math.sin((tau * i) / 48))
    bore.closePath()
    arm.holes.push(bore)
    const slot = new T.Path()
    slot.moveTo(-11, 3.91)
    for (let i = 1; i <= 24; i++) {
      const a = (Math.PI * i) / 24
      slot.lineTo(-11 + 3.68 * Math.sin(a), 0.23 + 3.68 * Math.cos(a))
    }
    for (let i = 0; i <= 24; i++) {
      const a = (Math.PI * i) / 24
      slot.lineTo(-24.1 - 2.46 * Math.sin(a), 0.62 - 2.46 * Math.cos(a))
    }
    slot.closePath()
    arm.holes.push(slot)
    const g = new T.ExtrudeGeometry(arm, {
      depth: 2.91,
      bevelSize: 0.22,
      bevelThickness: 0.21,
      bevelSegments: 2,
      curveSegments: 20,
    })
    add(yoke, g.translate(413, 21, side * 20.55 - 1.455))
    raceband(black, side, 14.98, 16.27, 2.99, 6.19)
    raceband(body, side, 16.27, 18.84, 2.99, 7.11, 0.34)
    raceband(bronze, side, 18.18, 18.61, 7.06, 7.21, 0.045)
    raceband(black, side, 18.84, 22.36, 2.99, 4.45)
    raceband(black, side, 22.28, 23.12, 3.02, 8.21)
    if (side > 0) {
      // Encoder scale. The brass index sweeps clockwise from twelve to three.
      raceband(satin, side, 23.12, 25.12, 4.61, 7.77, 0.29)
      raceband(steel, side, 24.26, 24.81, 7.68, 7.85, 0.085)
      raceband(bronze, side, 24.66, 25.04, 4.5, 4.69, 0.05)
      for (let j = 0; j <= 12; j++) {
        const a = (j * Math.PI) / 24,
          r = j % 3 ? 6.24 : 6.07
        const tick = new T.BoxGeometry(j % 3 ? 0.16 : 0.32, j % 3 ? 0.73 : 1.37, 0.072)
        add(
          j === 0 || j === 12 ? bronze : ink,
          tick.rotateZ(-a).translate(413 + r * Math.sin(a), 21 + r * Math.cos(a), 25.14)
        )
      }
      for (const a of [2.25, 4.03, 5.73])
        bolt(87 - 6.15 * Math.sin(a), 21 + 6.15 * Math.cos(a), 25.14, 1, 0.52)
    } else {
      // Compact drive bell with an exposed band of copper windings.
      raceband(body, side, 23.12, 24.08, 3.04, 8.32)
      raceband(copper, side, 24.08, 25.79, 3.04, 7.64)
      for (let i = 0; i < 18; i++) {
        const a = (i * tau) / 18
        add(
          satin,
          new T.BoxGeometry(1.58, 1, 1.79)
            .rotateZ(a)
            .translate(413 - 7.79 * Math.sin(a), 21 + 7.79 * Math.cos(a), -24.92)
        )
      }
      axle(grip, 87, 21, -26.25, 8.33, 1.15, -1, 48, 7.91)
      axle(satin, 87, 21, -26.99, 5.22, 0.34, -1, 48, 4.87)
      axle(bronze, 87, 21, -27.22, 3.91, 0.13, -1, 48, 3.76)
      axle(black, 87, 21, -27.35, 3.59, 0.15, -1, 48)
      bolt(87, 21, -27.42, -1, 0.88)
      for (let j = 0; j < 6; j++) {
        const a = (tau * j) / 6
        bolt(87 + 6.61 * Math.sin(a), 21 + 6.61 * Math.cos(a), -26.82, -1, 0.49)
      }
    }
    // Gasketed, removable rear clevis. Wires stay outboard of the moving body.
    plate(black, 119.51, 21.71, side * 21.53, 0.98, 14.3, 9.95, 0.4)
    plate(satin, 117.94, 21.71, side * 21.53, 2.44, 13.62, 9.45, 0.69)
    plate(body, 115.32, 21.71, side * 21.53, 4.46, 12.15, 7.61, 0.62)
    for (const y of [18.35, 25.17]) bolt(115.64, y, side * 25.31, side, 0.91)
    for (let i = -1; i <= 1; i++) {
      const path = new T.CatmullRomCurve3(
        [
          [93.33, 0.26],
          [95.41, 0.35],
          [99, 0.55],
          [110, 0.74],
          [114, 0.97],
        ].map(([s, y]) => new T.Vector3(...xyz(s, 21 + y + i * 1.31, side * 17.96)))
      )
      add(i === 0 ? copper : loom, new T.TubeGeometry(path, 11, 0.57, 8))
    }
    plate(black, 93.81, 21.3, side * 17.65, 2.31, 5.52, 2.21, 0.55)
    plate(black, 112.5, 21.76, side * 17.76, 3.02, 5.18, 2.49, 0.56)
  }
  bake(carrier, 'Gimbal')
  return root
}
