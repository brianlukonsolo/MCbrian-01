import paths from './streamlines.json' with { type: 'json' }
import * as T from 'three'
import { rig, shadowCatcher } from './light.js'
export function studio(scene, model) {
  const { exterior, lines, prop, body, skins, equipment, details, hardware } = model
  rig(scene)
  exterior.traverse((m) => {
    if (m.isMesh) m.castShadow = m.receiveShadow = !m.userData.isShield
  })
  const shade = shadowCatcher(exterior)
  scene.add(shade)
  const solid = skins.map((m) => m.material)
  scene.add(exterior)
  const wires = new T.Group(),
    xray = new T.Group()
  const colors = { body: 0x99e8f9, wing: 0x88d6fa, fin: 0x8de8e4, prop: 0xffcc88, glass: 0xffdd9e }
  for (const kind of Object.keys(colors)) {
    const pts = []
    for (const l of lines.filter((l) => l.kind === kind)) {
      for (let i = 1; i < l.pts.length; i++) pts.push(l.pts[i - 1], l.pts[i])
    }
    const g = new T.BufferGeometry().setFromPoints(pts)
    wires.add(
      new T.LineSegments(
        g,
        new T.LineBasicMaterial({
          color: colors[kind],
          transparent: true,
          opacity: kind === 'glass' ? 0.98 : 0.73,
          depthWrite: false,
        })
      )
    )
    if (kind !== 'prop')
      xray.add(
        new T.LineSegments(
          g,
          new T.LineBasicMaterial({
            color: colors[kind],
            transparent: true,
            opacity: kind === 'glass' ? 0.9 : 0.26,
            depthWrite: false,
          })
        )
      )
  }
  const rim = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 n, e;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        e=isOrthographic?vec3(0,0,1):-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 n, e;
      void main() {
        float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.5);
        gl_FragColor=vec4(.17+.25*f,.65+.28*f,1.,.072+f*.56);
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })

  scene.add(equipment)
  const frame = new T.MeshStandardMaterial({
    color: 0x69d7eb,
    emissive: 0x0a466d,
    metalness: 0.38,
    roughness: 0.3,
  })
  for (const row of body.slice(2, -2)) {
    const center = row.reduce((a, p) => a.add(p), new T.Vector3()).divideScalar(row.length)
    const path = new T.CatmullRomCurve3(
      row.map((p) => p.clone().lerp(center, 0.034)),
      true
    )
    xray.add(new T.Mesh(new T.TubeGeometry(path, 48, 0.01, 5, true), frame))
  }
  scene.add(wires, xray)
  const flow = new T.Group()
  const curves = paths.map((path) => path.map(([x, y, z]) => new T.Vector3(5 - 10 * x, 10 * z, 10 * y)))
  const mid = new T.Vector3()
  const dots = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(curves.length * 3 * 3), 3)
  dots.setAttribute('position', pos)
  const balls = new T.Points(
    dots,
    new T.PointsMaterial({
      size: 4.2,
      sizeAttenuation: false,
      color: 0xceffff,
      transparent: true,
      opacity: 0.89,
    })
  )
  balls.frustumCulled = false
  flow.add(balls)
  for (const i of [0, 1]) {
    const pts = []
    curves.forEach((p, j) => {
      if (j % 2 === i) for (let s = 1; s < p.length; s++) pts.push(p[s - 1], p[s])
    })
    flow.add(
      new T.LineSegments(
        new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({
          color: i ? 0x54ffd6 : 0x5dc0ff,
          opacity: 0.54,
          transparent: true,
          depthWrite: false,
        })
      )
    )
  }
  scene.add(flow)
  const move = (t) => {
    curves.forEach((path, j) => {
      for (let d = 0; d < 3; d++) {
        const u = ((t * 0.00026 + d / 3 + j * 0.03173) % 1) * (path.length - 1)
        const k = Math.floor(u)
        mid.copy(path[k]).lerp(path[k + 1], u - k)
        pos.setXYZ(j * 3 + d, mid.x, mid.y, mid.z)
      }
    })
    pos.needsUpdate = true
  }
  move(0)
  // A fading datum grid and soft projected shadow, never an opaque floor.
  const floor = new T.Mesh(
    new T.PlaneGeometry(56, 56),
    new T.ShaderMaterial({
      uniforms: { amount: { value: 1 }, technical: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying vec2 p;
      void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
      varying vec2 p;
      uniform float amount,technical;
      float grid(float scale){
        vec2 q=p*scale;
        vec2 aa=max(fwidth(q),vec2(.00001));
        vec2 g=abs(fract(q-.5)-.5)/aa;
        return (1.-min(min(g.x,g.y),1.))*(1.-smoothstep(.12,.8,max(aa.x,aa.y)));
      }
      void main(){
        float fade=1.-smoothstep(3.,14.,length(p));
        float lines=(grid(1.)*.082+grid(.25)*.072)*fade;
        float a=length((p+vec2(.36,-.18))*vec2(.24,.84));
        float b=length((p-vec2(.24,.2))*vec2(1.3,.19));
        float shadow=(exp(-a*a*.86)*.38+exp(-b*b*1.5)*.22)*(1.-technical);
        gl_FragColor=vec4(vec3(.56,.7,.84)*lines/max(.001,lines+shadow), amount*min(.78,shadow+lines));
      }`,
    })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.02
  floor.renderOrder = -1
  scene.add(floor)

  return {
    flowBounds: curves.flatMap((row) => [row[0], row.at(-1)]),
    pose(i, t) {
      model.visor.position.setScalar(0)
      model.visor.visible = true
      const ratio = i === 1 ? T.MathUtils.smoothstep(t, 0.1, 0.94) : i === 2 ? 1 : 0.24
      model.interior.getObjectByName('Camera tilt').rotation.z = (-ratio * Math.PI) / 2
      const rotor = prop.getObjectByName('Rotor')
      rotor.rotation.x =
        i === 6 ? t * Math.PI * 1.45 : i === 7 ? -0.53 + t * 1.04 : i === 8 ? 0.51 + t * 0.55 : 0
    },
    isolate(shot) {
      const inside = shot === 'pi' || shot === 'bay'
      exterior.visible = !inside && document.body.dataset.mode !== 'wire'
      for (const c of equipment.children) {
        c.visible =
          shot === 'pi' ? /^05 /.test(c.name) : shot === 'bay' ? !/^(10|11|12) /.test(c.name) : true
        c.traverse((m) => {
          if (m.isMesh) m.castShadow = m.receiveShadow = inside
        })
      }
    },
    setMode(mode) {
      exterior.visible = mode !== 'wire'
      wires.visible = mode === 'wire'
      flow.visible = mode === 'flow'
      equipment.visible = mode !== 'wire'
      shade.visible = mode === 'solid'
      details.visible = mode !== 'xray'
      if (xray.visible) exterior.add(model.interior)
      else details.add(model.interior)
      hardware.getObjectByName('Servo covers and hinges').visible = mode !== 'xray'
      model.controls.forEach((c) => c.setAngle(flow.visible && c.kind === 'ruddervator' ? -0.573 : 0))
      xray.visible = mode === 'xray'
      skins.forEach((m, i) => {
        m.material = xray.visible ? rim : solid[i]
        m.castShadow = m.receiveShadow = !xray.visible
      })
      prop.visible = true
      floor.material.uniforms.technical.value = mode === 'solid' ? 0 : 1
    },
    move,
    update(camera) {
      const bright = document.body.dataset.mode === 'solid'
      shade.visible =
        bright &&
        !document.body.classList.contains('macro') &&
        camera.isPerspectiveCamera &&
        camera.position.y > 0.01
      shade.material.opacity = 0.85 * T.MathUtils.smoothstep(camera.position.y, 0, 5.5)
      floor.visible = !bright && !!camera.isPerspectiveCamera && camera.position.y > 0
      floor.material.uniforms.amount.value = T.MathUtils.smoothstep(camera.position.y, 0, 0.85)
    },
  }
}
