import * as THREE from 'three'
import { finishDrive } from './motor.js'

const turn = Math.PI * 2
const mm = 0.01 // the one-metre airframe spans ten model units, nose to spinner

// A single vertex at each end closes the loft without duplicate seams or
// zero-area faces. Both the hub and the blade use the same ring winding.
function loft(start, end, sections, sides, point) {
  const vertices = [...start]
  const indices = []
  for (const section of sections) {
    const offset = vertices.length / 3
    for (let i = 0; i < sides; i++) {
      vertices.push(...point(section, (turn * i) / sides))
      const a = offset + i
      const b = offset + ((i + 1) % sides)
      if (offset === 1) indices.push(0, b, a)
      else indices.push(a - sides, b - sides, a, a, b - sides, b)
    }
  }
  const tip = vertices.length / 3
  vertices.push(...end)
  for (let i = 0; i < sides; i++) {
    indices.push(tip - sides + i, tip - sides + ((i + 1) % sides), tip)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Approximate blade silhouette with dimensions informed by APC's 6×4E data:
// https://www.apcprop.com/propeller-technical-data-files/6x4E-PERF.PE0
// Representative sections only. Use the manufactured propeller on a real model.
function bladeGeometry(base, safety, alloy) {
  // Radius, chord, thickness, axial offset, tangential offset (mm), root twist (degrees).
  // Past the root the nominal 101.6 mm pitch defines the twist.
  const stations = [
    [3.0, 9.5, 4.3, 0.0, 0.0, 6],
    [5.5, 11.7, 3.6, 0.3, 0.3, 13],
    [7.5, 12.0, 3.0, 0.6, 0.5, 21],
    [11.0, 13.3, 2.3, 1.1, 0.5, 34],
    [14.5, 15.0, 2.0, 1.6, 0.4, 41],
    [16.6, 15.7, 1.9, 1.8, 0.2, 42.6],
    [18.5, 15.9, 1.8, 1.8, 0.0],
    [22.0, 15.8, 1.8, 1.8, -0.3],
    [26.0, 15.4, 1.7, 1.5, -0.5],
    [31.0, 14.9, 1.6, 1.0, -0.6],
    [38.0, 14.0, 1.4, 0.4, -0.7],
    [45.0, 12.9, 1.3, -0.3, -0.8],
    [52.0, 11.6, 1.1, -0.8, -0.8],
    [60.0, 10.0, 0.9, -1.4, -1.0],
    [68.0, 8.1, 0.7, -1.9, -1.1],
    [72.0, 7.0, 0.6, -2.1, -1.2],
    [74.0, 5.7, 0.5, -2.2, -1.5],
    [75.3, 3.8, 0.4, -2.3, -1.8],
    [76.0, 1.6, 0.3, -2.4, -2.2],
  ]
  // Place visibility stripes in the skin itself. Short transition intervals
  // avoid stacked coplanar decals when viewed at a glancing angle.
  const bands = [
    [61.5, 62.5, alloy],
    [64.3, 69.7, safety],
  ]
  for (const [start, end] of bands)
    for (const r of [start - 0.025, start, end, end + 0.025]) {
      const k = stations.findIndex((s) => s[0] > r)
      const a = stations[k - 1],
        b = stations[k]
      const f = (r - a[0]) / (b[0] - a[0])
      stations.splice(k, 0, [r, ...a.slice(1).map((n, i) => n + (b[i + 1] - n) * f)])
    }
  // Keep the most distant point on the nominal 76.2 mm swept radius.
  const tip = [-2.4, Math.sqrt(76.2 ** 2 - 2.4 ** 2), -2.4]
  const geometry = loft([0, 3, 0], tip, stations, 24, ([r, chord, thickness, x, z, root], a) => {
    const beta = root ? THREE.MathUtils.degToRad(root) : Math.atan(101.6 / (turn * r))
    const u = Math.cos(a),
      v = Math.sin(a)
    const t = chord * 0.5 * u
    const h = thickness * 0.48 * v * (1 + 0.32 * u) + chord * 0.02 * v * v
    return [x + t * Math.sin(beta) + h * Math.cos(beta), r, z + t * Math.cos(beta) - h * Math.sin(beta)]
  })
  const { position } = geometry.attributes
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const r = position.getY(i)
    const band = bands.find(([a, b]) => r >= a - 0.001 && r <= b + 0.001)
    colors.push(...(band ? band[2] : base).toArray())
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry.scale(mm, mm, mm)
}

export function createPropeller() {
  const assembly = new THREE.Group()
  assembly.name = 'Pusher assembly'
  const rotor = new THREE.Group()
  rotor.name = 'Rotor'
  rotor.position.set(-4.8, 0.19, 0)
  assembly.add(rotor)

  const finish = (name, color, metalness, roughness) =>
    new THREE.MeshStandardMaterial({ name, color, metalness, roughness })
  const gunmetal = finish('Black anodised motor casing', 0x2d343e, 0.67, 0.28)
  const silver = finish('Turned titanium', 0xbfc3c6, 0.83, 0.245)
  const copper = finish('Lacquered copper windings', 0xed7738, 0.73, 0.205)
  const grey = finish('Graphite reinforced hub', 0x24272c, 0.11, 0.42)
  const amber = finish('Signal amber enamel', 0xffb008, 0.12, 0.31)
  const basalt = finish('Satin basalt spinner', 0x3a414b, 0.78, 0.22)
  const composite = finish('Graphite blades with visibility bands', 0xffffff, 0.1, 0.35)
  composite.vertexColors = true

  // Axial offsets from the propeller plane (positive toward the nose), radii in mm.
  function turned(parent, name, material, profile) {
    const geometry = loft(
      [profile[0][0], 0, 0],
      [profile.at(-1)[0], 0, 0],
      profile,
      40,
      ([x, r], theta) => [x, r * Math.cos(theta), r * Math.sin(theta)]
    )
    const mesh = new THREE.Mesh(geometry.scale(mm, mm, mm), material)
    if (parent === assembly) mesh.position.copy(rotor.position)
    mesh.name = name
    parent.add(mesh)
  }

  // The 34 mm flange mates with the shell at station 922 mm from the nose.
  // Mount, collet and spinner are illustrative envelopes for packaging.
  turned(assembly, 'Tail flange', gunmetal, [
    [46.3, 10],
    [46.3, 12.9],
    [47, 13.15],
    [51.5, 13.15],
    [53, 15],
    [54, 16.6],
    [55, 17],
    [58, 17],
    [58, 15],
  ])
  turned(assembly, 'Mounting collar', silver, [
    [51, 14.3],
    [51.4, 15],
    [52.7, 15.2],
    [53.1, 14.5],
  ])

  // BA-2305-1960 body envelope 29.1 × 22.6 mm, centred at station 945 mm.
  turned(assembly, 'Motor backplate', gunmetal, [
    [40.2, 10.5],
    [40.2, 12],
    [41.8, 14.25],
    [42.05, 14.4],
    [44.7, 14.4],
    [44.9, 14.35],
    [46.3, 13.2],
    [46.3, 11],
  ])
  turned(assembly, 'Laminated stator core', gunmetal, [
    [26.5, 6.1],
    [27.3, 7.3],
    [40.5, 7.3],
    [41, 6],
  ])
  turned(rotor, 'BA-2305-1960 outrunner bell', gunmetal, [
    [30.2, 12.3],
    [30.2, 14.3],
    [30.45, 14.55],
    [37.8, 14.55],
    [38.05, 14.4],
    [38.6, 14.4],
    [38.8, 14.15],
    [38.8, 13.1],
  ])
  turned(rotor, 'Front bearing carrier', gunmetal, [
    [23.7, 3.8],
    [23.7, 5.9],
    [24.25, 6.45],
    [26.2, 6.45],
    [26.5, 6.2],
    [26.5, 5.7],
  ])
  turned(rotor, 'Drive shaft', silver, [
    [2, 1.8],
    [2, 2],
    [43, 2],
    [43, 1.8],
  ])
  turned(rotor, 'Propeller collet', silver, [
    [3.175, 4.5],
    [3.175, 5.6],
    [3.6, 6.0],
    [5.4, 6.0],
    [6, 5.4],
    [7, 4.5],
    [15.8, 4.5],
    [17.0, 3.6],
    [17.0, 3],
  ])
  turned(rotor, 'APC 6x4E hub', grey, [
    [-3.175, 5],
    [-3.175, 5.9],
    [-2.8, 6.35],
    [2.8, 6.35],
    [3.175, 5.9],
    [3.175, 5],
  ])
  turned(rotor, 'Spinner collar', silver, [
    [-4.8, 5],
    [-4.6, 6.0],
    [-3.5, 6.0],
    [-3.175, 5.5],
  ])
  turned(rotor, 'Spinner', basalt, [
    [-20, 0.1],
    [-19.92, 0.3],
    [-19.3, 0.7],
    [-17, 1.83],
    [-14, 3.1],
    [-11, 4.3],
    [-8, 5.3],
    [-6.6, 5.65],
    [-5.2, 5.8],
    [-4.8, 5.8],
    [-4.65, 5.6],
    [-4.65, 5],
  ])
  finishDrive(assembly, rotor, { gunmetal, silver, copper, amber, basalt })
  const blade = bladeGeometry(grey.color, amber.color, silver.color)
  for (let i = 0; i < 2; i++) {
    const mesh = new THREE.Mesh(blade, composite)
    mesh.name = `Pusher blade ${i + 1}`
    mesh.rotation.x = Math.atan2(2.4, Math.sqrt(76.2 ** 2 - 2.4 ** 2)) + Math.PI * i
    rotor.add(mesh)
  }
  return assembly
}
