import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Blend each airfoil into the near-elliptic body at its own station.
// Spanwise intersection is solved for every point of the contour.
export function fairings(spec, section, dims) {
  const group = new T.Group()
  group.name = 'Root fairings'
  const graphite = new T.MeshStandardMaterial({
    name: 'Graphite fairings',
    color: 0x242b2f,
    roughness: 0.42,
    metalness: 0.28,
    side: T.DoubleSide,
  })
  const seal = new T.MeshStandardMaterial({
    name: 'Joint seal',
    color: 0x0f151c,
    roughness: 0.52,
    metalness: 0.1,
  })
  const seam = []
  for (const tail of [true, false])
    for (const side of [1, -1]) {
      const axis = tail ? new T.Vector3(0, 156, 205 * side).normalize() : new T.Vector3(0, 0, side)
      const L = tail ? Math.hypot(156, 205) : 665
      const at = (u, f, d) => section(spec, tail, side, d / L).point(u, f)
      const ring = []
      for (const face of [1, -1])
        for (let i = 0; i < 73; i++) {
          if (i === 72 && face === -1) continue
          const t = face === 1 ? i / 72 : 1 - i / 72
          const u = t * t,
            d = tail ? 12 : 45
          const n = at(Math.min(1, u + 0.00002), face, d)
            .sub(at(Math.max(0, u - 0.00002), face, d))
            .cross(axis)
            .normalize()
            .multiplyScalar(face * side)
          if (i === 0 && face === 1) n.set(1, 0, 0)
          if (u > 0.9) n.multiplyScalar(Math.max(0.03, (1 - u) * 10))
          const contact = (out) => {
            let lo = 0,
              hi = 70
            for (let k = 0; k < 15; k++) {
              const d = (hi + lo) * 0.5
              const p = at(u, face, d).addScaledVector(n, out * 0.01)
              const [w, up, down] = dims(500 - 100 * p.x)
              const radial = ((100 * p.z) / w) ** 2 + ((200 * p.y - up - down) / (up - down)) ** 2
              if (radial > 1) hi = d
              else lo = d
            }
            return (lo + hi) * 0.5
          }
          const scale = tail ? 0.58 : 1
          const v = []
          for (const [a, b] of [
            [-0.85, 6.0],
            [0.12, 5.9],
            [0.28, 4.9],
            [0.65, 3.7],
            [1.29, 2.56],
            [2.09, 1.74],
            [3.35, 1.09],
            [5.3, 0.66],
            [7.7, 0.45],
            [9.3, 0.29],
            [9.8, -0.06],
          ]) {
            const out = b * scale
            v.push(at(u, face, contact(out) + a * scale).addScaledVector(n, out * 0.01))
          }
          ring.push(v)
        }
      const pos = [],
        idx = []
      const N = ring[0].length
      for (let i = 0; i < ring.length; i++) {
        for (let j = 0; j < N; j++) {
          pos.push(...ring[i][j].toArray())
          if (j === N - 1) continue
          const a = i * N + j,
            b = ((i + 1) % ring.length) * N + j
          if (side > 0) idx.push(a, b, b + 1, a, b + 1, a + 1)
          else idx.push(a, b + 1, b, a, a + 1, b + 1)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      const obj = new T.Mesh(g, graphite)
      obj.name = (side > 0 ? 'Starboard' : 'Port') + (tail ? ' tail' : ' wing') + ' root fillet'
      group.add(obj)
      const curve = new T.CatmullRomCurve3(
        ring.map((r) => r[1]),
        true
      )
      seam.push(new T.TubeGeometry(curve, 148, tail ? 0.004 : 0.0065, 6, true))
    }
  const seals = new T.Mesh(mergeGeometries(seam), seal)
  seals.name = 'Root perimeter seals'
  group.add(seals)
  return group
}
