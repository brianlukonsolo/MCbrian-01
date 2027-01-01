import * as T from 'three'
// HDR light tent. Rectangular diffusion frames are projected onto a
// floating-point panorama, preserving the bright edge reflections.
export function rig(scene) {
  const w = 1024,
    h = 512,
    data = new Uint16Array(w * h * 4)
  const cards = []
  const v = (...a) => new T.Vector3(...a)
  function card(x, y, z, rx, ry, power, temp = 0) {
    const n = v(x, y, z).normalize()
    const a = v(0, 1, 0).cross(n).normalize()
    const b = n.clone().cross(a)
    cards.push({ n, a, b, rx, ry, power, temp })
  }
  card(2.4, 4, 1, 0.9, 0.34, 3.9, 0.03)
  card(-4, 4.4, -3, 1.15, 0.075, 5.2, -0.1)
  card(1.55, 1.05, -2.6, 0.52, 0.19, 2.9, -0.055)
  card(-0.4, 0.8, 3, 0.94, 0.075, 2.9, 0.01)
  card(-2, 0.25, 0.3, 0.38, 0.73, 1.8, 0.04)
  card(4, 0.64, 0.4, 0.16, 0.87, 2.5, 0.045)
  const d = new T.Vector3(),
    pi = Math.PI
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x / w - 0.5) * pi * 2,
        r = (y / h - 0.5) * pi
      d.set(Math.cos(u) * Math.cos(r), Math.sin(r), Math.sin(u) * Math.cos(r))
      let k = d.y < 0 ? 0.19 + 0.04 * Math.cos(r * 3) : 0.09 + 0.24 * d.y
      if (d.y > -0.13 && d.y < 0.07) k *= 0.35
      let t = -0.008
      for (const p of cards) {
        const m = d.dot(p.n)
        if (m < 0.31) continue
        const l = Math.abs(d.dot(p.a) / m / p.rx),
          f = Math.abs(d.dot(p.b) / m / p.ry)
        const z = Math.max(l, f)
        if (z > 1.18) continue
        const intensity =
          p.power * (1 - T.MathUtils.smoothstep(z, 0.93, 1.18)) * (1 - 0.14 * f - 0.12 * l)
        k += intensity
        t += intensity * p.temp
      }
      const at = (x + y * w) * 4
      data[at] = T.DataUtils.toHalfFloat(k + t)
      data[at + 1] = T.DataUtils.toHalfFloat(k)
      data[at + 2] = T.DataUtils.toHalfFloat(k - t)
      data[at + 3] = T.DataUtils.toHalfFloat(1)
    }
  const env = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.magFilter = env.minFilter = T.LinearFilter
  env.needsUpdate = true
  scene.environment = env
  function light(x, y, z, color, intensity) {
    const l = new T.DirectionalLight(color, intensity)
    l.position.set(x, y, z)
    scene.add(l)
    return l
  }
  const key = light(5, 10, 2, 0xfff4e9, 1.54)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -7.2,
    right: 7.2,
    top: 7.2,
    bottom: -7.2,
    near: 0.2,
    far: 25,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.00016
  key.shadow.normalBias = 0.009
  light(-1, 6.1, -7.5, 0xf2fbff, 0.9)
  light(-6, 1, 5, 0xe5f0ff, 0.33)
}
// Build a soft shadow from actual projected triangles. Wider penumbra
// for elevated aerofoils than for the lower fuselage and propeller.
export function shadowCatcher(exterior) {
  const size = 1024
  const canvas = () => {
    const el = document.createElement('canvas')
    el.width = el.height = size
    return el.getContext('2d')
  }
  const result = canvas()
  const passes = Array.from({ length: 4 }, () => canvas())
  const a = new T.Vector3(),
    ox = -0.32,
    oz = -0.18
  exterior.updateMatrixWorld(true)
  exterior.traverse((m) => {
    if (!m.isMesh) return
    const { index, attributes } = m.geometry
    const p = attributes.position
    const pts = []
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      const h = a.y + 0.63
      pts.push([512 + (a.x + h * ox) * 54, 512 + (a.z + h * oz) * 54, h])
    }
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => pts[index ? index.getX(i + j) : i + j])
      const h = (a[2] + b[2] + c[2]) / 3
      for (const ctx of [passes[h < 0.43 ? 0 : h < 0.82 ? 1 : 2], passes[3]]) {
        ctx.beginPath()
        ctx.moveTo(a[0], a[1])
        ctx.lineTo(b[0], b[1])
        ctx.lineTo(c[0], c[1])
        ctx.fill()
      }
    }
  })
  passes.forEach((ctx, i) => {
    result.filter = 'blur(' + [6, 17, 28, 57][i] + 'px)'
    result.globalAlpha = [0.38, 0.23, 0.21, 0.18][i]
    result.drawImage(ctx.canvas, 0, 0)
  })
  const tex = new T.CanvasTexture(result.canvas)
  const plane = new T.Mesh(
    new T.PlaneGeometry(size / 54, size / 54),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  )
  plane.rotation.x = -Math.PI / 2
  plane.position.y = -0.63
  plane.renderOrder = -2
  return plane
}
