import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { prototype } from './finish.js'
import { showcase } from './cinema.js'
import { studio } from './studio.js'

async function main() {
  const el = (id) => document.getElementById(id)
  const canvas = el('view')
  const viewport = el('viewer')
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene()
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.865
  const model = await prototype()
  const stage = studio(scene, model)
  const perspective = new T.PerspectiveCamera(30, 1, 0.025, 180)
  const v = (...p) => new T.Vector3(...p)
  const modes = [...document.querySelectorAll('button[data-mode]')]
  const views = [...document.querySelectorAll('button[data-view]')]
  let cinema,
    openCanopy = false,
    raised = 0
  const lift = el('lift')
  const tilt = model.interior.getObjectByName('Camera tilt')
  const pitch = el('pitch')
  function aim(degrees) {
    pitch.value = String(degrees)
    el('degrees').textContent = degrees + '°'
    tilt.rotation.z = (-Math.PI / 180) * degrees
    renderer.shadowMap.needsUpdate = true
    requestDraw()
  }
  pitch.oninput = () => aim(+pitch.value)
  el('ahead').onclick = () => aim(0)
  el('nadir').onclick = () => aim(90)
  function openShield(active, now = false) {
    openCanopy = active
    renderer.shadowMap.needsUpdate = true
    lift.setAttribute('aria-pressed', active)
    lift.querySelector('span').textContent = active ? 'Fit dome' : 'Remove dome'
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) raised = active ? 1 : 0
    requestDraw()
  }
  lift.onclick = () => openShield(!openCanopy)
  const inspections = {
    nose: { at: [4.045, 0.064, 0], dir: [1.67, 0.47, 2.56], width: 2.2, height: 1.34 },
    optics: { at: [4.13, -0.051, 0], dir: [1.16, -2.37, 1.35], width: 1.8, height: 1.2 },
    motor: { at: [-4.602, 0.19, 0], dir: [-1.46, 0.67, 3.35], width: 1.03, height: 0.52 },
    aileron: { at: [0.033, 0.26, 4.46], dir: [0.67, 4, 1.75], width: 1.07, height: 0.83 },
    pi: { at: [1.635, 0.107, 0], dir: [-1.39, 2.4, 1.73], width: 1.25, height: 1.06, inside: true },
    bay: { at: [1.91, 0.009, 0], dir: [-0.55, 1.82, 1.71], width: 4.81, height: 1.62, inside: true },
  }
  let macro = null
  const detail = el('detail'),
    shots = el('shots')
  function menu(open) {
    shots.hidden = !open
    detail.setAttribute('aria-expanded', open)
  }
  detail.onclick = () => menu(shots.hidden)
  document.addEventListener('pointerdown', (e) => {
    if (!el('selector').contains(e.target)) menu(false)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !shots.hidden) {
      menu(false)
      detail.focus()
    }
  })
  for (const b of shots.querySelectorAll('button'))
    b.onclick = () => {
      menu(false)
      if (document.body.dataset.mode !== 'solid') setMode('solid')
      select('original', b.dataset.detail === 'all' ? null : b.dataset.detail)
      detail.focus({ preventScroll: true })
    }
  const presets = {
    tunnel: [5.6, 4.1, 14.8],
    original: [13.2, 8.5, 20.0],
    top: [0, 1, 0.000001],
    bottom: [0, -1, 0.000001],
    front: [1, 0, 0],
    rear: [-1, 0, 0],
    left: [0, 0, -1],
    right: [0, 0, 1],
  }
  let camera,
    controls,
    current,
    active,
    scheduled = false
  let referenceTarget, referenceRadius
  const sample = model.lines.flatMap((l) => l.pts)
  const flowSample = sample.concat(stage.flowBounds)
  const axis = el('axis').getContext('2d')

  function drawAxis() {
    const inv = camera.quaternion.clone().invert()
    const ends = [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)].map((vec, i) => ({
      p: vec.applyQuaternion(inv),
      color: ['#ff9685', '#a3db9e', '#8dc5ff'][i],
      label: 'XYZ'[i],
    }))
    axis.clearRect(0, 0, 240, 240)
    axis.save()
    axis.translate(120, 120)
    axis.textBaseline = 'middle'
    axis.textAlign = 'center'
    axis.font = '600 25px Segoe UI, sans-serif'
    for (const { p, color, label } of ends.sort((a, b) => a.p.z - b.p.z)) {
      const x = p.x * 77,
        y = -p.y * 77
      axis.strokeStyle = color
      axis.lineWidth = 3.4
      axis.beginPath()
      axis.moveTo(0, 0)
      axis.lineTo(x, y)
      axis.stroke()
      axis.fillStyle = color
      axis.beginPath()
      axis.arc(x, y, 20, 0, Math.PI * 2)
      axis.fill()
      axis.fillStyle = '#18202a'
      axis.fillText(label, x, y + 1)
    }
    axis.restore()
  }

  let play = !matchMedia('(prefers-reduced-motion: reduce)').matches,
    clock = 0
  const pause = el('pause')
  pause.textContent = play ? 'Pause traces' : 'Play traces'
  pause.onclick = () => {
    play = !play
    pause.textContent = play ? 'Pause traces' : 'Play traces'
    requestDraw()
  }
  function setMode(mode) {
    document.body.dataset.mode = mode
    for (const b of modes) b.setAttribute('aria-pressed', b.dataset.mode === mode)
    el('concept').hidden = !['xray', 'flow'].includes(mode)
    el('concept').innerHTML =
      mode === 'flow'
        ? 'R2 study · 14 m/s · Vortex-lattice streamlines · Motion slowed<br>Wing and tail only · No propeller wake or flow separation'
        : 'Proposed equipment · Pi 5 and independent autopilot'
    pause.hidden = mode !== 'flow'
    if (mode === 'flow') select('tunnel')
    else if (macro || current === 'tunnel') select('original')
    stage.setMode(mode)
    if (camera) frame()
    renderer.shadowMap.needsUpdate = true
    requestDraw()
  }
  function mark(view) {
    if (active === view) return
    active = view
    for (const b of views) b.setAttribute('aria-pressed', b.dataset.view === view)
  }
  function select(view, shot = null) {
    openShield(false, true)
    lift.hidden = !['nose', 'optics'].includes(shot)
    el('aim').hidden = lift.hidden
    aim(shot === 'optics' ? 90 : shot === 'nose' ? 25 : 19)
    macro = inspections[shot] || null
    document.body.classList.toggle('macro', !!macro)
    el('shotName').textContent = macro
      ? shots.querySelector('[data-detail="' + shot + '"]').textContent
      : 'Inspect'
    for (const b of shots.querySelectorAll('button'))
      b.setAttribute('aria-pressed', b.dataset.detail === (shot || 'all'))
    stage.isolate(shot)
    renderer.shadowMap.needsUpdate = true
    controls?.dispose()
    current = view
    const original = ['original', 'tunnel'].includes(view)
    // Orbit on a reference plane. Lens zoom lets us inspect the fuselage
    // without moving the camera straight through the nearer wing.
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 140)
    const target = macro
      ? v(...macro.at)
      : original
        ? v(0, 0.25, 0)
        : v(0, ['top', 'bottom'].includes(view) ? 0 : 0.37, 0)
    camera.position.copy(
      macro
        ? v(...macro.dir)
            .normalize()
            .multiplyScalar(Math.max(3.6, macro.width * 2.7))
            .add(target)
        : v(...presets[view])
    )
    if (!original) camera.position.multiplyScalar(32).add(target)
    controls = new OrbitControls(camera, canvas)
    controls.target.copy(target)
    controls.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches
    controls.dampingFactor = 0.15
    controls.rotateSpeed = 0.7
    controls.zoomSpeed = 2
    controls.minZoom = macro ? 0.07 : 0.25
    controls.maxZoom = macro ? 6 : 32
    controls.maxTargetRadius = 12
    controls.zoomToCursor = true
    controls.autoRotateSpeed = 0.84
    controls.update()
    referenceTarget = target.clone()
    referenceRadius = controls.getDistance()
    const orientation = camera.quaternion.clone()
    controls.addEventListener('change', () => {
      mark(macro || camera.quaternion.angleTo(orientation) > 0.002 ? null : view)
      frame()
      requestDraw()
    })
    controls.addEventListener('start', () => spin(false))
    mark(macro ? null : view)
    spin(false)
    resize()
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(viewport.clientWidth, viewport.clientHeight, false)
    frame()
    requestDraw()
  }

  // Measure the model in the current orientation at the *initial* distance.
  // Reframing on that virtual camera leaves manual dolly, zoom and pan intact.
  function frame() {
    const w = viewport.clientWidth,
      h = viewport.clientHeight
    const portrait = w <= 590 && w < h
    const availW = w - (portrait ? 24 : Math.max(135, 0.15 * w))
    const availH = h - (portrait ? 392 : h <= 600 ? 121 : 182)
    const cx = portrait ? w / 2 : w * 0.481
    const cy = portrait ? h * 0.5 - 18 : h * 0.501
    const inverse = camera.quaternion.clone().invert()
    const pt = new T.Vector3()
    let left = Infinity,
      right = -Infinity,
      down = Infinity,
      up = -Infinity
    if (macro) {
      right = macro.width / 2
      left = -right
      up = macro.height / 2
      down = -up
    } else
      for (const p of document.body.dataset.mode === 'flow' ? flowSample : sample) {
        pt.copy(p).sub(referenceTarget).applyQuaternion(inverse)
        const f = ['original', 'tunnel'].includes(current)
          ? referenceRadius / (referenceRadius - pt.z)
          : 1
        left = Math.min(left, pt.x * f)
        right = Math.max(right, pt.x * f)
        down = Math.min(down, pt.y * f)
        up = Math.max(up, pt.y * f)
      }
    const units = Math.min(availW / (right - left), Math.max(120, availH) / (up - down))
    const ox = cx - (left + right) * 0.5 * units,
      oy = cy + (up + down) * 0.5 * units
    if (['original', 'tunnel'].includes(current)) {
      const ff = units * referenceRadius
      perspective.fov = T.MathUtils.radToDeg(2 * Math.atan(h / (2 * ff)))
      perspective.zoom = camera.zoom
      perspective.setViewOffset(w, h, w / 2 - ox, h / 2 - oy, w, h)
    }
    camera.left = -ox / units
    camera.right = (w - ox) / units
    camera.top = oy / units
    camera.bottom = (oy - h) / units
    camera.updateProjectionMatrix()
  }
  function zoom(factor) {
    const old = camera.zoom
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
    const centre = v((camera.left + camera.right) / 2, (camera.top + camera.bottom) / 2, 0)
    const shift = centre.applyQuaternion(camera.quaternion).multiplyScalar(1 / old - 1 / camera.zoom)
    camera.position.add(shift)
    controls.target.add(shift)
    frame()
    controls.update()
    requestDraw()
  }
  function spin(on) {
    controls.autoRotate = on
    el('spin').setAttribute('aria-pressed', on)
    el('spin').title = on ? 'Stop rotation' : 'Auto-rotate'
    requestDraw()
  }
  function requestDraw() {
    if (!scheduled) {
      scheduled = true
      requestAnimationFrame(draw)
    }
  }
  let prev = 0
  function draw(time) {
    scheduled = false
    if (cinema?.active) {
      cinema.draw(time)
      el('loading').hidden = true
      document.body.dataset.ready = 'yes'
      return
    }
    const next = openCanopy ? 1 : 0
    if (raised !== next) {
      const delta = Math.min(0.09, Math.max(0.002, (time - prev) * 0.0015))
      raised += T.MathUtils.clamp(next - raised, -delta, delta)
      renderer.shadowMap.needsUpdate = true
      requestDraw()
    }
    const h = raised * raised * (3 - 2 * raised)
    model.visor.position.set(1.69 * h, 0.055 * h, 0)
    controls.update(Math.min(0.05, (time - prev) / 1000))
    if (document.body.dataset.mode === 'flow' && play) {
      clock += Math.min(75, time - prev)
      stage.move(clock)
      requestDraw()
    }
    prev = time
    const view = ['original', 'tunnel'].includes(current) ? perspective : camera
    if (view === perspective) {
      view.position.copy(camera.position)
      view.quaternion.copy(camera.quaternion)
    }
    if (macro) {
      view.position.x += h * 0.72
      view.position.y += h * 0.03
      view.zoom = camera.zoom * (1 - 0.51 * h)
      view.updateProjectionMatrix()
    }
    stage.update(view)
    renderer.render(scene, view)
    document.body.classList.toggle('closeup', !!macro || camera.zoom > 1.18)
    drawAxis()
    el('loading').hidden = true
    document.body.dataset.ready = 'yes'
    el('minus').disabled = camera.zoom <= controls.minZoom + 0.0001
    el('plus').disabled = camera.zoom >= controls.maxZoom - 0.0001
    if (controls.autoRotate) requestDraw()
  }
  for (const b of views) b.onclick = () => select(b.dataset.view)
  for (const b of modes) b.onclick = () => setMode(b.dataset.mode)
  el('plus').onclick = () => zoom(1.25)
  el('minus').onclick = () => zoom(0.8)
  el('home').onclick = () => select('original')
  el('spin').onclick = () => spin(!controls.autoRotate)
  if (!document.fullscreenEnabled) el('full').style.display = 'none'
  el('full').onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  document.addEventListener('fullscreenchange', () => {
    el('full').title = document.fullscreenElement ? 'Exit full screen (F)' : 'Full screen (F)'
    el('full').setAttribute('aria-label', el('full').title)
  })
  window.addEventListener('keydown', (e) => {
    if (cinema?.active || e.target.tagName === 'INPUT' || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key.startsWith('Arrow')) {
      const delta = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
      delta.theta += { ArrowLeft: -0.096, ArrowRight: 0.096 }[e.key] || 0
      delta.phi += { ArrowUp: -0.096, ArrowDown: 0.096 }[e.key] || 0
      camera.position.setFromSpherical(delta.makeSafe()).add(controls.target)
      spin(false)
      controls.update()
    } else if (e.key === '+' || e.key === '=') zoom(1.16)
    else if (e.key === '-') zoom(1 / 1.16)
    else if (e.key === 'Home' || e.key === '0') select('original')
    else if (e.key === 'f' && document.fullscreenEnabled) el('full').click()
    else return
    e.preventDefault()
  })
  window.addEventListener('resize', resize)
  canvas.addEventListener('dblclick', () => (cinema?.active ? cinema.exit() : select('original')))
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true
    requestDraw()
  })
  setMode('solid')
  select('original')
  cinema = showcase({
    scene,
    renderer,
    stage,
    canvas,
    el,
    requestDraw,
    beforeFilm() {
      select('original')
      setMode('solid')
      controls.enabled = false
      model.visor.position.set(0, 0, 0)
    },
    enterStudio() {
      select('original')
      setMode('solid')
      requestDraw()
    },
  })
  const query = new URLSearchParams(location.search)
  if (query.has('cockpit')) select('original', 'nose')
  else if (!query.has('studio')) cinema.run()
}
main().catch((error) => {
  document.body.classList.add('unavailable')
  console.warn('Could not start the 3D viewer.', error)
})
