import * as T from 'three'

// Render the product and its depth on a transparent stage. The second
// pass computes lens softness in view space, before grading and output.
export function createLens(renderer, scene) {
  const v = (...p) => new T.Vector3(...p)
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const gl = renderer.getContext()
  const half = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, {
    type: half ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: depth,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  const u = {
    source: { value: target.texture },
    zbuffer: { value: depth },
    frame: { value: new T.Vector2() },
    lens: { value: new T.Vector4() },
    phase: { value: 0 },
    brightness: { value: 1 },
    softness: { value: 0 },
  }
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const pass = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
   varying vec2 st;
   uniform sampler2D source,zbuffer;
   uniform vec2 frame;
   uniform vec4 lens;
   uniform float phase,brightness,softness;
   float noise(vec2 p){
     vec3 p3=fract(vec3(p.xyx)*.1031);
     p3+=dot(p3,p3.yzx+33.33);
     return fract((p3.x+p3.y)*p3.z);
   }
   float viewDepth(vec2 p){
     float z=texture2D(zbuffer,p).r;
     return lens.x*lens.y/(lens.y-z*(lens.y-lens.x));
   }
   void main(){
     vec2 p=st-.5;
     float rand=noise(gl_FragCoord.xy);
     float dist=viewDepth(st);
     vec4 base=texture2D(source,st);
     float blur=clamp((abs(dist-lens.z)/max(.1,dist))*lens.w*softness,0.,1.);
     float radius=blur*max(3.,frame.y*.008);
     vec4 colour=base;
     float sum=1.;
     if(base.a>.01&&radius>.47){
       float a=rand*6.283185;
       vec2 e=vec2(cos(a),sin(a));
       for(int i=0;i<18;i++){
         float k=(float(i)+.5)/18.;
         vec2 xy=st+radius*sqrt(k)*e/frame;
         e=mat2(-.737369,.67549,-.67549,-.737369)*e;
         vec4 sampleColor=texture2D(source,xy);
         float w=1.-.92*smoothstep(.0,.2,(dist-viewDepth(xy))/max(dist,.01));
         colour+=sampleColor*w;sum+=w;
       }
     }
     colour/=sum;
     // Curved cyclorama with a travelling pool of light behind the aircraft.
     vec2 q=vec2(p.x*1.28+.07*cos(phase),p.y-.055+.055*sin(phase));
     float fog=exp(-4.*dot(q,q));
     float bounce=exp(-pow((p.y+.23)*6.,2.)-4.*p.x*p.x);
     vec3 back=mix(vec3(.003,.007,.012),vec3(.07,.121,.159),fog)
        +vec3(.018,.026,.034)*bounce;
     vec3 rgb=colour.rgb+back*(1.-colour.a);
     rgb*=1.-.46*smoothstep(.12,.72,length(p));
     rgb=rgb*vec3(1.015,.995,.974)+vec3(.0012,.002,.0046);
     gl_FragColor=vec4(rgb*brightness,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     gl_FragColor.rgb+=vec3((rand-.5)*.012);
   }
  `,
  })
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), pass))
  const rim = new T.DirectionalLight(0x9cdfff, 0.9),
    fill = new T.DirectionalLight(0xffcf96, 0.68)
  const lamp = scene.children.filter((m) => m.isDirectionalLight),
    levels = lamp.map((m) => m.intensity)
  const shadow = scene.children.find((m) => m.isMesh && m.material.map?.isCanvasTexture)
  rim.position.set(-3, 4, -5)
  fill.position.set(3, -2, 3)
  scene.add(rim, fill)
  const originalExposure = renderer.toneMappingExposure
  function enable(on) {
    rim.visible = fill.visible = on
    lamp.forEach((l, i) => (l.intensity = levels[i] * (on ? [0.67, 0.33, 0.4][i] : 1)))
    renderer.toneMappingExposure = on ? 0.69 : originalExposure
  }
  enable(false)
  const size = new T.Vector2()
  function shoot(camera, focus, amount, phase, brightness) {
    renderer.getDrawingBufferSize(size)
    const scale = Math.min(1, Math.sqrt(3300000 / (size.x * size.y)))
    const w = Math.round(size.x * scale),
      h = Math.round(size.y * scale)
    if (w !== target.width || h !== target.height) target.setSize(w, h)
    u.frame.value.set(w, h)
    u.lens.value.set(camera.near, camera.far, focus, 0.83 / Math.tan((camera.fov * Math.PI) / 360))
    u.softness.value = amount
    u.phase.value = phase
    u.brightness.value = brightness
    rim.position.set(-1 + 4.4 * Math.sin(phase), 3.15, -4)
    fill.position.set(4, -1.6, 3 + 3 * Math.cos(phase))
    if (shadow) shadow.visible = false
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, ortho)
  }
  return { enable, shoot }
}
