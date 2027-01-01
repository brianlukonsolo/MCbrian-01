import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { shots, take, duration } from './sequence.js'
import { createLens } from './lens.js'
const { lerp, degToRad, radToDeg, smoothstep } = T.MathUtils
const two = (n) => String(n).padStart(2, '0')
export function showcase({ scene, renderer, stage, canvas, el, requestDraw, enterStudio, beforeFilm }) {
  const lens = createLens(renderer, scene)
  const cam = new T.PerspectiveCamera(25, 1, 0.06, 90)
  const manual = new OrbitControls(cam, canvas)
  manual.enabled = false
  manual.enableDamping = false
  manual.rotateSpeed = 0.72
  manual.minDistance = 0.65
  manual.maxDistance = 62
  const toggle = el('toggle'),
    scrub = el('scrub'),
    slate = el('slate')
  const query = new URLSearchParams(location.search)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const bars = shots.map((shot) => {
    const box = document.createElement('div')
    const i = document.createElement('i')
    box.append(i)
    el('chapters').append(box)
    return i
  })
  let active = false,
    playing = false,
    held = false,
    seconds = 0,
    index = -1,
    prev,
    focus = 0,
    phase = 0,
    dim = 1,
    force = false
  function play(on) {
    playing = on
    prev = undefined
    if (on) held = false
    toggle.dataset.playing = String(on)
    toggle.setAttribute('aria-label', on ? 'Pause' : 'Play')
    toggle.title = (on ? 'Pause' : 'Play') + ' (Space)'
    requestDraw()
  }
  function seek(s) {
    seconds = (s + duration) % duration
    held = false
    prev = undefined
    force = true
    requestDraw()
  }
  function run() {
    if (active) return
    beforeFilm()
    index = -1
    active = true
    force = true
    document.body.classList.add('cinema')
    canvas.setAttribute(
      'aria-label',
      'Automatic MCbrian 01 showcase. Drag to pause and orbit, Space to resume, Escape to explore.'
    )
    lens.enable(true)
    manual.enabled = true
    seek(0)
    play(!reduce && !query.has('still'))
  }
  function exit() {
    if (!active) return
    active = false
    manual.enabled = false
    play(false)
    document.body.classList.remove('cinema')
    canvas.setAttribute(
      'aria-label',
      'Interactive 3D model of MCbrian 01. Drag to orbit, scroll to zoom, Home to reset.'
    )
    lens.enable(false)
    stage.isolate(null)
    stage.pose(-1, 0)
    enterStudio()
  }
  function previous() {
    seek((index - 1) * take)
  }
  function next() {
    seek((index + 1) * take)
  }
  manual.addEventListener('start', () => {
    if (active) {
      held = true
      play(false)
    }
  })
  manual.addEventListener('change', () => {
    if (active && held) requestDraw()
  })
  el('film').onclick = run
  el('explore').onclick = exit
  el('prevShot').onclick = previous
  el('nextShot').onclick = next
  toggle.onclick = () => play(!playing)
  el('cineFull').onclick = () => el('full').click()
  if (!document.fullscreenEnabled) el('cineFull').hidden = true
  scrub.oninput = () => seek(Math.min(Number(scrub.value), duration - 0.02))
  scrub.addEventListener('pointermove', (e) => {
    const r = scrub.getBoundingClientRect()
    const i = Math.floor(T.MathUtils.clamp((e.clientX - r.x) / r.width, 0, 0.99999) * shots.length)
    scrub.title = two(i + 1) + '  ·  ' + shots[i].title
  })
  document.addEventListener('visibilitychange', () => {
    prev = undefined
    if (active && !document.hidden) requestDraw()
  })
  window.addEventListener('keydown', (e) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target === scrub && e.key !== 'Escape') return
    if (e.key === 'Escape') exit()
    else if (e.key === ' ' && e.target.tagName !== 'BUTTON') play(!playing)
    else if (e.key === 'ArrowLeft') previous()
    else if (e.key === 'ArrowRight') next()
    else if (e.key === 'Home') seek(0)
    else if (e.key.toLowerCase() === 'f') el('cineFull').click()
    else return
    e.preventDefault()
  })
  function draw(time) {
    if (prev !== undefined && playing && !document.hidden)
      seconds = (seconds + Math.max(0, Math.min(0.25, (time - prev) / 1000))) % duration
    prev = time
    const i = Math.floor(seconds / take),
      shot = shots[i]
    const t = seconds / take - i
    if (i !== index || force) {
      stage.isolate(shot.isolated ? 'pi' : null)
      renderer.shadowMap.needsUpdate = true
      el('filmLabel').textContent = shot.label
      el('slateno').textContent = two(i + 1) + ' / ' + two(shots.length)
      el('filmTitle').textContent = shot.title
      index = i
      force = false
    }
    const aspect = canvas.width / canvas.height
    cam.aspect = aspect
    if (!held) {
      const f = 0.53 * t + 0.47 * t * t * (3 - 2 * t)
      const { a, b } = shot
      const triplet = (j) => a[j].map((k, n) => lerp(k, b[j][n], f))
      cam.position.set(...triplet(0))
      manual.target.set(...triplet(1))
      cam.zoom = 1
      cam.up.set(0, 1, 0)
      cam.lookAt(manual.target)
      cam.rotateZ(degToRad(lerp(a[3], b[3], f)))
      const mult = Math.max(1, (shot.focus >= 0.3 ? 1.21 : 1.66) / aspect)
      cam.fov = 2 * radToDeg(Math.atan(Math.tan(degToRad(lerp(a[2], b[2], f)) * 0.5) * mult))
      phase = (seconds * 2 * Math.PI) / 18
      const fade = Math.min(t, 1 - t)
      dim =
        (!playing && !query.has('capture')) || reduce || (i === 0 && t < 0.12)
          ? 1
          : lerp(0.55, 1, smoothstep(fade, 0, 0.046))
    } else dim = 1
    cam.updateProjectionMatrix()
    focus = cam.position.distanceTo(manual.target) * (i === 2 ? 0.951 + 0.011 * t : i === 1 ? 0.99 : 1)
    const slide = reduce || !playing || i === 0 ? 1 : smoothstep(t, 0, 0.117)
    slate.style.opacity = 0.42 + 0.58 * slide
    slate.style.transform = 'translateY(' + (1 - slide) * 7 + 'px)'
    scrub.value = seconds
    el('filmTime').firstChild.nodeValue = '00:' + two(Math.floor(seconds)) + ' '
    bars.forEach((b, k) => (b.style.transform = 'scaleX(' + (k < i ? 1 : k === i ? t : 0) + ')'))
    stage.pose(i, t)
    if (i === 6 || i === 7 || i === 8 || (i === 1 && t > 0.455)) renderer.shadowMap.needsUpdate = true
    stage.update(cam)
    lens.shoot(cam, focus, held ? 0 : shot.focus, phase, dim)
    if (playing && !document.hidden) requestDraw()
  }
  // Exact time sampling for review sheets and the separate movie export.
  if (query.has('capture'))
    window.sampleFilm = (s) => {
      playing = false
      held = false
      seconds = s % duration
      draw(performance.now())
    }
  return {
    get active() {
      return active
    },
    draw,
    run,
    exit,
    seek,
  }
}
