import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Installation envelopes, not manufacturing drawings. Coordinates are mm aft
// of the nose, mm above datum, mm to starboard. The R2 mass stations stay fixed.
export function createInternals() {
  const assembly = new T.Group()
  assembly.name = 'MCbrian 01 equipment and wing structure'
  const point = ([s, y, z]) => new T.Vector3(500 - s, y, z)
  const up = new T.Vector3(0, 1, 0)
  const finish = (name, color, metalness = 0.02, roughness = 0.43, emissive = 0) =>
    new T.MeshStandardMaterial({ name, color, emissive, metalness, roughness })
  const black = finish('Glass-filled nylon', 0x22282d)
  const socket = finish('Socket and recesses', 0x070b10, 0, 0.65)
  const silver = finish('Brushed aluminium', 0xc6ced1, 0.67, 0.31)
  const steel = finish('Tin-plated steel', 0x8d959f, 0.83, 0.24)
  const brass = finish('Plated terminals', 0xefbb56, 0.76, 0.28)
  const ceramic = finish('Ceramic and silkscreen', 0xf2e8d5, 0.03, 0.39)
  const jade = finish('Pi green solder mask', 0x08724a, 0.18, 0.31)
  const indigo = finish('Autopilot solder mask', 0x2d335a, 0.14, 0.35)
  const amber = finish('Connector dielectric', 0xffae12)
  const blue = finish('SuperSpeed insert', 0x1686db)
  const orange = finish('Pack shrink wrap', 0xee5323, 0.07, 0.3)
  const rubber = finish('Harness braid and retainers', 0x313435, 0.01, 0.68)
  const red = finish('Positive silicone', 0xd9291e)
  const signal = finish('Signal insulation', 0xf7ad39)
  const spar = finish('Pultruded carbon', 0x283644, 0.36, 0.29)
  const led = finish('Power LED', 0x5ce58a, 0, 0.21, 0x18bf54)
  const hose = finish('Pneumatic line', 0x91bec3, 0.06, 0.34)
  const copper = finish('Enamelled copper', 0xaf582b, 0.69, 0.24)

  // Batch by component and finish, retaining independently named assemblies.
  let pieces
  function part(name, build) {
    pieces = new Map()
    build()
    const group = new T.Group()
    group.name = name
    for (const [mat, list] of pieces) {
      const geometry = mergeGeometries(list)
      geometry.scale(0.01, 0.01, 0.01)
      const mesh = new T.Mesh(geometry, mat)
      mesh.name = name + ' · ' + mat.name
      group.add(mesh)
      list.forEach((g) => g.dispose())
    }
    assembly.add(group)
  }
  function place(mat, geo, p) {
    const v = point(p)
    geo.translate(v.x, v.y, v.z)
    if (!pieces.has(mat)) pieces.set(mat, [])
    pieces.get(mat).push(geo)
  }
  const box = (mat, p, l, h, w) => place(mat, new T.BoxGeometry(l, h, w), p)

  // Two rounded profiles with a moulded edge. Split cap normals keep PCB
  // faces flat in glancing light, unlike smoothing a single extruded box.
  function mould(mat, p, l, h, w, r, bevel = Math.min(0.18, h * 0.18, r * 0.45)) {
    const pos = [],
      ix = [],
      uv = []
    const corners = 3,
      n = corners * 4
    const ring = (y, inset, link) => {
      const off = pos.length / 3
      for (let j = 0; j < n; j++) {
        const quad = Math.floor(j / corners),
          a = ((quad + (j % corners) / (corners - 1)) * Math.PI) / 2
        const x = (quad === 0 || quad === 3 ? 1 : -1) * (l / 2 - r) + (r - inset) * Math.cos(a)
        const z = (quad < 2 ? 1 : -1) * (w / 2 - r) + (r - inset) * Math.sin(a)
        pos.push(x, y, z)
        uv.push(x / l + 0.5, z / w + 0.5)
        if (link) {
          const i = off + j,
            k = off + ((j + 1) % n)
          ix.push(i - n, i, k, k, k - n, i - n)
        }
      }
    }
    ring(-h / 2, bevel, false)
    ring(-h / 2 + bevel, 0, true)
    ring(h / 2 - bevel, 0, true)
    ring(h / 2, bevel, true)
    for (const sign of [-1, 1]) {
      const i = pos.length / 3
      ring((sign * h) / 2, bevel, false)
      for (let j = 1; j < n - 1; j++) {
        if (sign < 0) ix.push(i, i + j, i + j + 1)
        else ix.push(i, i + j + 1, i + j)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ix)
    g.computeVertexNormals()
    place(mat, g, p)
  }
  function rod(mat, a, b, r, n = 10) {
    const d = point(b).sub(point(a))
    const g = new T.CylinderGeometry(r, r, d.length(), n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()))
    place(
      mat,
      g,
      a.map((v, i) => (v + b[i]) / 2)
    )
  }
  function disc(mat, s, y, z, r, h, n = 12) {
    place(mat, new T.CylinderGeometry(r, r, h, n), [s, y, z])
  }
  function loom(mat, points, r = 0.87) {
    const path = new T.CatmullRomCurve3(points.map(point))
    place(mat, new T.TubeGeometry(path, points.length * 3, r, 7), [500, 0, 0])
  }
  function screw(s, y, z, r = 1.35, mat = steel) {
    disc(mat, s, y + 0.21, z, r, 0.42)
    disc(socket, s, y + 0.424, z, r * 0.49, 0.022, 6)
  }
  function fins(s, y, z, length, width, count, height = 4, thickness = 0.82) {
    for (let i = 0; i < count; i++)
      box(silver, [s, y, z + width * (i / (count - 1) - 0.5)], length, height, thickness)
  }
  // Small chip resistors with tinned end caps, and gull-wing ICs.
  function passives(s, y, z, count, base = black, pitch = 2.2) {
    for (let i = 0; i < count; i++) {
      box(steel, [s + i * pitch, y + 0.23, z], 1.15, 0.46, 2.05)
      box(base, [s + i * pitch, y + 0.27, z], 1.2, 0.5, 1.34)
    }
  }
  function chip(s, y, z, l, w, pins) {
    box(black, [s, y + 0.73, z], l, 1.46, w)
    disc(ceramic, s - l * 0.35, y + 1.46, z - w * 0.35, 0.25, 0.05, 6)
    for (let j = 0; j < pins; j++) {
      const x = s + l * ((j + 0.5) / pins - 0.5)
      box(steel, [x, y + 0.22, z], Math.min(0.56, (l / pins) * 0.58), 0.38, w + 1.85)
    }
  }
  // Small insulation displacement headers. Slots and crimp contacts are
  // modelled separately so they remain legible in the exported GLB.
  function header(s, y, z, n, pitch = 1.32) {
    const w = n * pitch + 1.48
    box(ceramic, [s, y + 1.52, z], 4.25, 3.04, w)
    box(black, [s, y + 3.04, z], 2.65, 0.12, w - 0.96)
    for (let i = 0; i < n; i++) box(brass, [s, y + 3.2, z + pitch * (i - (n - 1) / 2)], 0.5, 0.28, 0.42)
  }
  function bundle(points, separation = 0.95, axis = 2, colors = [black, red, signal]) {
    colors.forEach((mat, i) => {
      const d = separation * (i - (colors.length - 1) / 2)
      loom(
        mat,
        points.map((p) => p.map((v, k) => (k === axis ? v + d : v))),
        separation * 0.475
      )
    })
  }
  part('01 Pitot and differential pressure sensor', () => {
    mould(indigo, [350, -12, -26], 24, 2, 13, 1.25)
    mould(black, [350, -8, -26], 13, 6, 10, 1)
    chip(342, -11, -26, 2.9, 3.7, 4)
    header(359, -11, -30, 3)
    for (const i of [-1, 1]) {
      rod(steel, [356, -8 + i * 2, -26], [361, -8 + i * 2, -26], 1.35)
      loom(
        hose,
        [
          [433, 7.6 + i * 1.3, -240],
          [442, 8 + 1.5 * i, -232],
          [444, 7 + 1.5 * i, -195],
          [437, 2 + 1.5 * i, -125],
          [428, -1 + 1.5 * i, -56],
          [385, -8 + 2 * i, -29],
          [360, -8 + 2 * i, -26],
        ],
        1.17
      )
    }
    rod(silver, [302, 7.6, -240], [433, 7.6, -240], 1.85, 18)
    rod(steel, [301, 7.6, -240], [304, 7.6, -240], 1.48, 18)
    rod(socket, [300.97, 7.6, -240], [301.01, 7.6, -240], 1.03, 16)
    for (const s of [313, 319, 398, 404]) rod(black, [s, 7.6, -240], [s + 0.75, 7.6, -240], 1.9, 18)
    for (const i of [-1, 1]) rod(socket, [316, 7.6, -240 + 1.7 * i], [316, 7.6, -240 + 1.86 * i], 0.47)
    rod(steel, [405, 7.6, -240], [432, 7.6, -240], 3.1, 18)
    rod(brass, [405, 7.6, -240], [408, 7.6, -240], 3.24, 18)
    bundle(
      [
        [359, -8, -30],
        [390, -8, -30],
        [410, 12, -28],
        [424, 15, -16],
      ],
      0.71,
      2,
      [black, red, ceramic, signal]
    )
  })
  part('02 GNSS and compass', () => {
    mould(jade, [151, 23, 0], 20, 2, 20, 1.7)
    mould(steel, [151, 25, 0], 19, 2, 19, 1.6)
    mould(ceramic, [151, 29, 0], 18, 6, 18, 1.5, 0.55)
    mould(silver, [151, 32.05, 0], 14.6, 0.18, 14.6, 1.16, 0.04)
    disc(brass, 151, 32.35, 2.1, 1.03, 0.5)
    disc(steel, 151, 32.6, 2.1, 0.49, 0.13)
    box(black, [151, 20.9, 0], 13, 2.2, 13)
    header(158, 18.98, -4.8, 5)
    bundle(
      [
        [160, 21, -5],
        [175, 21, -18],
        [262, 18, -25],
        [296, 2, -32],
        [382, 1, -33],
        [413, 13, -23],
        [425, 16, -15],
      ],
      0.66,
      1,
      [black, red, ceramic, signal, blue, jade]
    )
  })
  part('03 RC receiver and aerials', () => {
    mould(black, [134, -6, 0], 42, 6, 21, 2.15, 0.64)
    mould(blue, [134, -3.04, 0], 33, 0.26, 17, 1.24)
    mould(black, [133, -2.9, 0], 26, 0.12, 14, 1.02)
    for (let j = 0; j < 3; j++) box(ceramic, [130, -2.82, -3 + j * 3], 15 - j * 3, 0.08, 0.87)
    box(led, [143, -2.62, 3.6], 2, 0.6, 1.25)
    box(socket, [154, -6, 0], 4, 5.3, 9)
    for (const i of [-1, 1]) {
      loom(
        black,
        [
          [114, -6, i * 6],
          [127, -10, i * 16],
          [154, -10, i * 30],
        ],
        0.65
      )
      rod(silver, [152, -10, i * 30], [168, -9, i * 32], 0.81)
    }
    bundle(
      [
        [155, -5, 0],
        [170, -3, 25],
        [265, 6, 26],
        [308, 4, 33],
        [380, 4, 33],
        [420, 10, 15],
      ],
      0.96,
      1
    )
  })
  part('04 Sliding 3S battery', () => {
    mould(rubber, [219, -15, 0], 118, 3, 39, 2.2)
    for (const i of [-1, 1]) box(black, [219, -12.6, i * 18.9], 113, 4, 1.6)
    for (let i = -1; i <= 1; i++) mould(orange, [219, -2 + i * 7.22, 0], 106.5, 7.2, 35, 4, 0.6)
    mould(black, [219, 8.88, 0], 80, 0.28, 32, 1.2, 0.05)
    for (const i of [-1, 1]) {
      // Webbing, buckle and keeper edges.
      const s = 219 + 30 * i
      for (const k of [-1, 1]) {
        box(rubber, [s, -2, k * 18.23], 10.6, 23.5, 1.2)
        box(steel, [s + k * 5.6, 10.48, 10], 0.98, 1.24, 9.8)
        box(steel, [s, 10.48, 10 + 4.6 * k], 11.3, 1.24, 0.98)
      }
      mould(rubber, [s, 9.7, 0], 10.6, 1.4, 37.4, 0.72)
      box(black, [s, 10.64, 4], 9.5, 1, 19)
      for (let j = 0; j < 10; j++) box(black, [s, 10.42, -16 + j], 10, 0.05, 0.36)
    }
    // Raised pack rating, kept vector-only for the offline model.
    const segments = { 2: 'abdeg', 3: 'abcdg', S: 'acdfg', 0: 'abcdef' }
    for (const [i, c] of [...'3S 2200'].entries()) {
      const s = 238.5 - i * 6.5,
        z = -3.2,
        mat = i < 2 ? amber : ceramic
      for (const bar of segments[c] || '') {
        const t = 'agd'.indexOf(bar)
        if (t >= 0) box(mat, [s, 9.06, z + (t - 1) * 5], 5.26, 0.1, 1.18)
        else
          box(
            mat,
            [s + ('bc'.includes(bar) ? -2.07 : 2.07), 9.06, z + ('bf'.includes(bar) ? -2.5 : 2.5)],
            1.12,
            0.1,
            4.06
          )
      }
    }
    box(orange, [219, 9.06, 5.35], 44, 0.1, 1.29)
    for (let i = 0; i < 2; i++) box(ceramic, [225 + i * 2, 9.06, 8.7 + i * 2], 32 - 4 * i, 0.1, 0.61)
    for (let i = 0; i < 10; i++) box(steel, [206.5 + i * 1.04, 9.06, 10], i % 3 ? 0.44 : 0.8, 0.1, 5)
    mould(amber, [281, -5, 0], 12, 8, 13, 1.42, 0.48)
    box(black, [281, -5, 0], 0.61, 8.06, 12.15)
    for (const i of [-1, 1]) {
      rod(black, [271, -5, i * 3.5], [275.6, -5, i * 3.5], 2.15)
      rod(brass, [287, -5, i * 3.5], [289, -5, i * 3.5], 2.22)
      rod(i < 0 ? red : black, [288, -5, i * 3.5], [292, -5, i * 3.5], 2.02)
    }
    bundle(
      [
        [270, -3, -11],
        [275, -1, -14],
        [281, 1, -20],
        [286, 2, -20],
      ],
      0.98,
      2,
      [red, black, black, black]
    )
    header(287, 1, -20, 4)
  })
  part('05 Raspberry Pi 5 with active cooler', () => {
    // Reference envelopes from Raspberry Pi drawings RP-008347-DS-1
    // and RP-008187-DS-1. Components and copper are visual approximations.
    mould(jade, [336, 6, 0], 85, 1.6, 56, 3)
    mould(black, [336, -1.9, 0], 87, 1.88, 57, 3)
    for (const s of [297, 355])
      for (const z of [-24.5, 24.5]) {
        disc(brass, s, 2.1, z, 2.76, 6.42, 6)
        disc(brass, s, 6.84, z, 3, 0.14)
        screw(s, 6.91, z, 2.37, silver)
      }
    // The USB-C input is on the opposite edge to the 40-pin header.
    for (const s of [304.7, 319.3, 332.7]) {
      const usb = s < 310
      mould(silver, [s, 8.46, -25.06], usb ? 9.08 : 7.49, 3.31, 7.76, 1.17, 0.38)
      box(socket, [s, 8.46, -28.98], usb ? 7.53 : 6.51, 2.25, 0.1)
      box(black, [s, 8.46, -29.07], 5, 0.56, 0.13)
    }
    box(black, [304.7, 8.46, -32.2], 9.21, 4.72, 6.44)
    for (const z of [-18.4, -1.1, 17.8]) {
      const eth = z > 10
      mould(silver, [371.07, 13.97, z], 18.12, 14.31, eth ? 15.8 : 14.6, 0.73, 0.26)
      for (const dz of [-4.65, 4.65]) {
        box(steel, [370.8, 21.14, z + dz], 6.9, 0.13, 1.55)
        box(silver, [372, 21.26, z + dz], 4, 0.19, 0.98)
      }
      if (eth) {
        box(socket, [380.19, 13.6, z], 0.16, 8.96, 12.8)
        box(socket, [380.19, 18.98, z], 0.16, 2.03, 5.46)
        for (const d of [-1, 1])
          box(d > 0 ? led : amber, [380.22, 19.48, z + d * 5.26], 0.26, 1.67, 2.61)
        for (let j = 0; j < 8; j++) box(brass, [380.31, 10.72, z + 1.19 * (j - 3.5)], 0.23, 2.6, 0.5)
      } else {
        for (const y of [10.88, 17.07]) {
          box(socket, [380.19, y, z], 0.16, 4.78, 12.9)
          box(z < -10 ? black : blue, [380.29, y - 0.74, z], 0.24, 1.74, 11.5)
          for (let j = 0; j < 4; j++)
            box(brass, [380.43, y - 0.38, z + (j - 1.5) * 2.5], 0.09, 0.46, 1.05)
        }
      }
    }
    box(black, [326, 8.16, 24.5], 50.8, 2.69, 5.08)
    for (let i = 0; i < 20; i++)
      for (const z of [23.23, 25.77]) {
        const s = 301.87 + i * 2.54
        box(brass, [s, 12.45, z], 0.65, 6, 0.65)
        disc(steel, s, 5.05, z, 0.81, 0.43, 7)
      }
    for (const s of [341.6, 348.3]) {
      box(ceramic, [s, 8, -22.73], 3.4, 2.4, 10.15)
      box(black, [s, 9.55, -22.73], 2.8, 0.88, 10.15)
      for (let i = 0; i < 10; i++) box(brass, [s - 1.94, 7.09, -26.51 + i * 0.83], 0.54, 0.44, 0.39)
    }
    box(steel, [301, 4.15, 1], 15, 2.13, 12.4)
    box(black, [294, 4.07, 1], 6.14, 1.21, 10.91)
    box(red, [292.22, 3.39, 1], 2.22, 0.18, 10.2)
    chip(320, 6.8, 1, 14, 14, 16)
    chip(340, 6.8, -3, 11, 12, 12)
    passives(306, 6.8, -19, 10, ceramic)
    passives(337, 6.8, 18, 8)
    passives(357, 6.8, -14, 2, ceramic)
    passives(357, 6.8, 11, 2)
    header(359, 6.8, 21, 4)
    header(306, 6.8, 19.34, 3)
    // Blower inlet, hub and stator, two push pins and the finned cold plate.
    mould(silver, [327.8, 10.03, 0], 63.5, 2.78, 34.21, 2.43)
    mould(black, [314.04, 14.78, 0.18], 33, 6.8, 33, 4.15)
    disc(socket, 314.04, 18.19, 0.18, 14.4, 0.11, 48)
    for (let j = 0; j < 21; j++) {
      const a = (j * Math.PI * 2) / 21
      const vane = new T.BoxGeometry(6.56, 1.51, 1.04).rotateX(0.4).rotateY(a + 0.6)
      place(rubber, vane, [314.04 - 10.7 * Math.cos(a), 18.88, 0.18 - 10.7 * Math.sin(a)])
    }
    disc(black, 314.04, 18.93, 0.18, 8.26, 1.47, 32)
    disc(rubber, 314.04, 19.77, 0.18, 6.77, 0.29, 32)
    const lip = new T.TorusGeometry(14.5, 0.56, 5, 48).rotateX(Math.PI / 2)
    place(black, lip, [314.04, 18.84, 0.18])
    fins(345.26, 15.34, 0, 28.38, 32.63, 18, 7.91, 0.63)
    for (const [s, z] of [
      [300.61, 13.58],
      [300.61, -13.58],
      [327.53, 13.58],
    ])
      screw(s, 18.18, z, 1.76)
    for (const [s, z] of [
      [329.32, -14.4],
      [355.72, 14.4],
    ]) {
      disc(black, s, 15.28, z, 2.5, 7.89)
      disc(black, s, 19.37, z, 3.07, 0.63)
      disc(rubber, s, 19.83, z, 1.65, 0.37)
    }
    bundle(
      [
        [327.56, 16.6, 16.23],
        [331, 13.9, 19.4],
        [348, 12.9, 20.4],
        [359, 10, 21],
      ],
      0.62,
      2,
      [black, red, signal, blue]
    )
  })
  part('06 Dedicated Pi power regulator', () => {
    mould(jade, [284, -28, 0], 45, 1.5, 20, 1.41)
    mould(black, [284, -23, 1], 37, 7, 17, 1.72)
    mould(silver, [285, -19.2, 0], 28, 1.3, 16, 1)
    fins(285, -16.6, 0, 28, 15, 7)
    for (const s of [265.42, 302.8]) {
      disc(black, s, -23.24, 0, 3.25, 8)
      disc(silver, s, -19.18, 0, 2.57, 0.31)
      box(black, [s, -19, 0], 3.72, 0.17, 0.37)
    }
  })
  part('07 Flight controller and isolation tray', () => {
    mould(black, [444, 5.4, 0], 52, 1.8, 32, 2)
    for (const y of [8, 16, 22.4]) mould(indigo, [444, y, 0], 52, 1.6, 32, 2)
    for (const s of [422, 466])
      for (const z of [-12, 12]) {
        disc(brass, s, 14.4, z, 1.92, 17.55, 6)
        disc(amber, s, 7.04, z, 2.63, 1.6, 12)
        disc(rubber, s, 20.36, z, 2.53, 2.63, 12)
        screw(s, 23.22, z, 1.86, silver)
      }
    chip(442, 23.2, 0, 12.5, 12.5, 14)
    chip(455, 23.2, 1, 6.5, 6.5, 9)
    passives(427, 23.2, -6, 4, ceramic)
    passives(427, 23.2, 6, 4)
    passives(452, 23.2, -5, 4, ceramic)
    passives(452, 23.2, 7.1, 4)
    disc(led, 459, 23.6, 11.5, 0.85, 0.94)
    box(amber, [430, 23.36, 0], 6, 0.24, 1)
    for (const i of [-1, 1]) {
      place(amber, new T.BoxGeometry(4.7, 0.24, 1.22).rotateY(i * 0.71), [428.41, 23.36, i * 1.39])
    }
    for (const z of [-12.75, 12.75]) {
      box(black, [441, 17.81, z], 26.12, 2.15, 4.64)
      for (let i = 0; i < 10; i++)
        for (const k of [-1, 1]) {
          const s = 429.5 + i * 2.54
          box(brass, [s, 22.04, z + 1.27 * k], 0.7, 7.46, 0.7)
          disc(steel, s, 23.33, z + 1.27 * k, 0.9, 0.26, 8)
        }
    }
    for (const s of [420, 468]) for (const z of [-6, 6]) header(s, 9.28, z, 6)
    header(421, 23.2, 0, 6)
    mould(steel, [466, 25, 0], 7.61, 3.6, 9.46, 0.82)
    box(socket, [469.84, 25, 0], 0.11, 2.4, 8.26)
    box(black, [470, 25, 0], 0.23, 0.63, 6.9)
    for (const s of [438, 451]) disc(copper, s, 11.9, 0, 4.52, 5.7)
  })
  part('08 Servo regulator', () => {
    mould(black, [414, -24, 0], 43, 13, 32, 2.17, 0.86)
    mould(silver, [414, -18.51, 0], 35, 1.78, 29, 1.2)
    fins(414, -16, 0, 29, 25, 9)
    for (const s of [395, 433]) for (const z of [-12, 12]) screw(s, -17.51, z)
    box(amber, [414, -30.56, 0], 34, 0.19, 26)
    box(black, [414, -30.69, 4.73], 31, 0.14, 2.14)
  })
  part('09 Motor speed controller', () => {
    mould(black, [352, -24, 0], 60, 8, 25, 2.1, 0.8)
    mould(red, [352, -24, 0], 43, 8.5, 25.6, 2, 0.55)
    mould(steel, [352, -20, 0], 40.75, 0.86, 22, 1.38)
    fins(352, -18, 0, 40, 21, 8)
    for (const i of [-1, 0, 1]) {
      rod(black, [379, -24, i * 7], [384, -24, i * 7], 2.18)
      loom(
        [red, black, signal][i + 1],
        [
          [382, -24, i * 7],
          [393, -19, 22 + i * 4],
          [432, -14, 26 + i * 4],
          [479, -16, 19 + i * 4],
          [560, -16, 6 + i * 4],
          [625, -16, 6 + i * 4],
          [680, -14, 22 + i * 4],
          [780, -6, 19 + i * 4],
          [873, 8, 9 + i * 4],
          [922, 19, i * 5],
        ],
        1.45
      )
    }
    for (const s of [568, 614]) mould(rubber, [s, -16, 6], 4, 4.3, 12.5, 0.92)
    for (const i of [-1, 1]) {
      rod(steel, [318, -24, i * 6], [323, -24, i * 6], 3.9, 14)
      rod(black, [315, -24, i * 6], [321, -24, i * 6], 3.7, 14)
    }
  })
  part('10 Main spar and centre joiner', () => {
    for (const i of [-1, 1]) {
      rod(spar, [463, -3.3, 0], [463.5, 32, 662 * i], 4.6, 18)
      rod(silver, [463, -3.3, 0], [463.08, 2, 100 * i], 6, 18)
      for (const z of [77, 93, 235, 385, 533]) {
        rod(
          black,
          [463, -3.3 + z * 0.053, (z - 2) * i],
          [463, -3.3 + z * 0.053, (z + 2) * i],
          z < 100 ? 6.6 : 5,
          18
        )
        if (z < 100)
          rod(
            steel,
            [463, -3.3 + z * 0.053, (z - 0.7) * i],
            [463, -3.3 + z * 0.053, (z + 0.7) * i],
            6.68,
            18
          )
      }
    }
  })
  // The crank, ball link, pushrod and control horns live in hardware.js.
  function servo(s, y, z, h, w) {
    const top = y + h / 2
    mould(black, [s, y, z], 23.6, h, w, 1.3, 0.48)
    mould(rubber, [s, top - 2.32, z], 23.86, 3.87, w + 0.24, 1.34, 0.37)
    mould(black, [s, top - 4.32, z], 23.95, 0.59, w + 0.29, 1.38, 0.12)
    for (const dx of [-9.3, 9.3])
      for (const dz of [w / 2 - 2, 2 - w / 2]) screw(s + dx, top - 0.38, z + dz, 0.94)
    disc(black, s + 7, top + 0.31, z, 4.41, 1.63, 18)
    disc(brass, s + 7, top + 1.25, z, 3.46, 0.71, 18)
    mould(amber, [s - 3.1, top - 0.31, z], 11, 0.18, 6.2, 0.55, 0.03)
    for (const d of [-1, 1]) box(black, [s - 3, top - 0.18, z + d], 8.42, 0.11, 0.91)
  }
  for (const i of [-1, 1]) {
    const side = i === 1 ? 'Starboard' : 'Port'
    part('11 ' + side + ' aileron servo and linkage', () => {
      const z = 444 * i
      servo(482, 20.4, z, 11.6, 24)
      rod(steel, [489, 26, z], [489, 31, z], 2.3, 16)
      bundle(
        [
          [475, 20, z],
          [474, 19, 404 * i],
          [474, 9, 215 * i],
          [474, 1, 69 * i],
          [470, 12, 16 * i],
        ],
        1.15,
        0
      )
    })
    part('12 ' + side + ' ruddervator servo and linkage', () => {
      const z = i * 20
      servo(592, -8, z, 24, 11.6)
      rod(steel, [599, 4, z], [599, 9, z], 2, 16)
      bundle(
        [
          [580, -7, z],
          [553, -8, 17 * i],
          [489, 4, 15 * i],
          [470, 14, 9 * i],
        ],
        1.05,
        2
      )
    })
  }
  part('13 Power and serial looms', () => {
    for (const i of [-1, 1]) {
      const insulation = i < 0 ? red : black
      loom(
        insulation,
        [
          [269, -5, i * 3.5],
          [289, -5, i * 3.5],
          [321, -7, 18 + i * 3],
          [381, -8, 21 + i * 3],
          [431, -11, 21 + i * 3],
          [449, 0, 21 + i * 3],
          [450, 10, 15],
        ],
        1.5
      )
      loom(
        insulation,
        [
          [292, -5, i * 4],
          [304, -12, i * 4],
          [305, -25, i * 4],
        ],
        1.4
      )
      loom(
        insulation,
        [
          [450, -4, 23 + i * 3],
          [415, -8, 23 + i * 3],
          [389, -18, 19 + i * 3],
          [381, -24, i * 5],
        ],
        1.38
      )
    }
    // Short right-angle USB-C lead, plus a separate serial loom at GPIO.
    loom(
      black,
      [
        [287, -21, -8],
        [282, -7, -18],
        [287, 6, -29],
        [297, 8.5, -33],
        [304.7, 8.46, -33],
      ],
      1.9
    )
    for (const s of [298, 299.5]) rod(rubber, [s, 8.46, -33], [s + 0.72, 8.46, -33], 2.16)
    box(black, [312.03, 14.52, 25.76], 7.62, 7.71, 2.55)
    bundle(
      [
        [312.03, 18.14, 25.76],
        [316, 20.72, 27.28],
        [355, 17.51, 28.58],
        [394, 11, 20],
        [418, 13, 6],
      ],
      1.1,
      2,
      [black, signal, ceramic]
    )
    bundle(
      [
        [434, -24, -9],
        [450, -17, -19],
        [470, -5, -20],
        [470, 12, -9],
      ],
      1.31,
      2
    )
  })
  return assembly
}
