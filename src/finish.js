import * as T from 'three'
import { createAirframe } from './airframe.js'
import { section } from './surfaces.js'
import { fairings } from './fairings.js'
import { finishShell, dims } from './shell.js'
import { addHardware } from './hardware.js'
import { createInternals } from './internals.js'
import maps from './maps.json' with { type: 'json' }
import spec from './spec.json' with { type: 'json' }

function wrapFoil(mesh, side, tail, control, material) {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const { position: p, normal: n, uv } = geo.attributes
  const direction = tail ? new T.Vector3(0, 156, 205 * side).normalize() : new T.Vector3(0, 0, side)
  const normal = tail ? new T.Vector3(0, 205, -156 * side).normalize() : new T.Vector3(0, 1, 0)
  const start = tail ? new T.Vector3(0, 0.19, 0.2 * side) : new T.Vector3()
  const at = new T.Vector3(),
    t = new T.Vector3()
  const color = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i += 3) {
    const back = [0, 1, 2].reduce((a, j) => a + t.fromBufferAttribute(n, i + j).dot(normal), 0) < 0
    for (let j = 0; j < 3; j++) {
      const idx = i + j
      at.fromBufferAttribute(p, idx).add(mesh.position)
      const distance = t.copy(at).sub(start).dot(direction) * 100
      const f = distance / (tail ? Math.hypot(156, 205) : 665)
      const s = 500 - at.x * 100
      const le = tail ? 740 + f * 55 : 403 + f * 26
      const u = Math.max(0.002, Math.min(0.998, (s - le) / (tail ? 150 - 62 * f : 200 - 85 * f)))
      uv.setXY(idx, distance / (tail ? 260 : 665), 1 - (u + (back ? 1 : 0)) * 0.5)
      const shadow = 1 - 0.58 * Math.exp(-Math.max(0, distance - (tail ? 10 : 45)) / (tail ? 12 : 31))
      const v = shadow * (control && u < (tail ? 0.71 : 0.76) ? 0.56 : 1)
      color.setXYZ(idx, v, v, v)
    }
  }
  geo.setAttribute('color', color)
  mesh.geometry = geo
  mesh.material = material
}
export async function prototype() {
  const loader = new T.TextureLoader()
  const textures = {}
  await Promise.all(
    Object.entries(maps).map(async ([k, url]) => {
      const m = await loader.loadAsync(url)
      m.anisotropy = 8
      m.name = k
      m.userData.mimeType = 'image/jpeg'
      if (k !== 'relief') m.colorSpace = T.SRGBColorSpace
      else m.wrapS = m.wrapT = T.RepeatWrapping
      textures[k] = m
    })
  )
  const lacquer = (label, map, x, y) => {
    const normalMap = textures.relief.clone()
    normalMap.repeat.set(x, y)
    return new T.MeshPhysicalMaterial({
      name: label,
      map: textures[map],
      normalMap,
      normalScale: new T.Vector2(0.076, 0.076),
      vertexColors: true,
      roughness: 0.432,
      metalness: 0.072,
      clearcoat: 0.53,
      clearcoatRoughness: 0.32,
      color: 0xfff1de,
      ior: 1.49,
    })
  }
  const materials = {
    body: lacquer('Honey maple · carbon keel', 'body', 9, 3),
    glass: new T.MeshPhysicalMaterial({
      name: 'Blue smoke · multilayer polycarbonate',
      color: 0x153f51,
      metalness: 0.09,
      roughness: 0.063,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      ior: 1.52,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  }
  for (const side of ['port', 'starboard'])
    for (const tail of [true, false]) {
      const key = side + (tail ? 'Tail' : '')
      materials[key] = lacquer(
        side + (tail ? ' tail' : ' wing') + ' · maple and twill',
        key,
        tail ? 3 : 6,
        3
      )
    }
  const model = createAirframe(),
    { exterior } = model
  const wings = []
  for (const m of [...exterior.children]) {
    if (!m.isMesh) continue
    if (m.name.startsWith('Window') || m.name.includes('fuselage')) {
      exterior.remove(m)
      m.geometry.dispose()
    } else {
      const right = m.name.startsWith('Starboard')
      const tail = /tail|rudder/.test(m.name)
      const key = (right ? 'starboard' : 'port') + (tail ? 'Tail' : '')
      wrapFoil(m, right ? 1 : -1, tail, /rudder|aileron/.test(m.name), materials[key])
      wings.push(m)
    }
  }
  // Sharper, angle-dependent shield reflections while keeping the camera legible.
  materials.glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
     float grazing=1.0-abs(dot(normalize(vViewPosition),normal));
     diffuseColor.a = clamp(0.17 + 0.74 * pow(grazing, 3.2) + 0.65 * min(0.51,length(outgoingLight)), 0.13, 0.91);
     #include <opaque_fragment>
   `
    )
  }
  const { details, shell, visor, interior } = finishShell(model, materials)
  details.add(fairings(spec, section, dims))
  const hardware = addHardware(model, spec, section)
  exterior.add(hardware)
  const equipment = createInternals()
  equipment.userData = { note: 'Conceptual apparatus, visual fit only.' }
  return Object.assign(model, {
    skins: [shell, ...wings],
    details,
    hardware,
    equipment,
    materials,
    visor,
    interior,
  })
}
