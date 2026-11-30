import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, Effect, EffectAttribute, ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { GradientEquirectTexture, WebGLPathTracer } from 'three-gpu-pathtracer'
import * as THREE from 'three'
import { INTERIOR } from '../materials'
import { useStore, view } from '../store'
import { SUN } from './World'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/**
 * 環境反射探針：在院子中央和帳幕內各拍一張 360° 環境圖。
 * 院子裡的銅器會映出天空、白色帷子和沙地；
 * 帳幕裡的金器只映出幽暗的金牆和燈光。
 */
export function EnvProbes({ C }: { C: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    let raf = 0
    let frame = 0
    const made: THREE.Texture[] = []
    const pmrem = new THREE.PMREMGenerator(gl)
    const capture = (pos: THREE.Vector3, size: number) => {
      const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType })
      const cam = new THREE.CubeCamera(0.05, 4000, rt)
      cam.position.copy(pos)
      scene.add(cam)
      cam.update(gl, scene)
      scene.remove(cam)
      const tex = pmrem.fromCubemap(rt.texture).texture
      rt.dispose()
      made.push(tex)
      return tex
    }
    const run = () => {
      frame++
      if (frame < 4) {
        raf = requestAnimationFrame(run)
        return
      }
      // 拍兩輪：第二輪時金屬已經有反射，互相映照會更真實
      for (let pass = 0; pass < 2; pass++) {
        const outside = capture(new THREE.Vector3(14 * C, 1.7, 7 * C), 256)
        const inside = capture(new THREE.Vector3(-12 * C, 2.2, 0), 128)
        scene.environment = outside
        scene.environmentIntensity = 0.9
        INTERIOR.forEach((m) => {
          m.envMap = inside
          m.envMapIntensity = 1.2
          m.needsUpdate = true
        })
      }
    }
    raf = requestAnimationFrame(run)
    return () => {
      cancelAnimationFrame(raf)
      pmrem.dispose()
      made.forEach((t) => t.dispose())
    }
  }, [gl, scene, C])
  return null
}

/**
 * 調色（在 AgX 之前，HDR 線性空間）：曝光、陰影偏冷青、亮部偏暖金，
 * 再加一點「膠片」對比與自然飽和度，避免 AgX 的灰濛濛。
 */
class GradeEffect extends Effect {
  constructor() {
    super(
      'GradeEffect',
      /* glsl */ `
      uniform float uExposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb * uExposure;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // 分離色調：暗部冷、亮部暖（以對數亮度分區）
        float k = smoothstep(-3.0, 1.5, log2(max(l, 1e-4)));
        c *= mix(vec3(0.86, 0.97, 1.12), vec3(1.07, 1.0, 0.9), k);
        // 自然飽和度：低飽和的地方多加一點
        float mx = max(c.r, max(c.g, c.b));
        float mn = min(c.r, min(c.g, c.b));
        float sat = (mx - mn) / max(mx, 1e-4);
        c = mix(vec3(l), c, 1.0 + 0.35 * (1.0 - sat));
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`,
      { uniforms: new Map([['uExposure', new THREE.Uniform(1.1)]]) },
    )
  }
}

/**
 * 螢幕空間光束（god rays）：從太陽在畫面上的位置往外做徑向取樣，
 * 只累積「看得到天空」的像素，所以帳棚、帷子、山脊會切出一道道光柱與影子。
 */
class SunShaftsEffect extends Effect {
  constructor(samples: number) {
    super(
      'SunShaftsEffect',
      /* glsl */ `
      uniform vec2 uSun; uniform float uAmt; uniform float uAspect;
      float sh_hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        if (uAmt <= 0.001) { outputColor = inputColor; return; }
        vec2 d = uSun - uv;
        vec2 st = d / float(SAMPLES) * 0.85;
        vec2 c = uv + st * sh_hash(uv * 913.0);
        float acc = 0.0, w = 1.0, tot = 0.0;
        for (int i = 0; i < SAMPLES; i++) {
          c += st;
          vec2 cc = clamp(c, 0.001, 0.999);
          float sky = step(0.99999997, readDepth(cc));
          acc += sky * w;
          tot += w;
          w *= 0.96;
        }
        acc /= tot;
        float r = length(d * vec2(uAspect, 1.0));
        float fall = exp(-r * 2.2);
        vec3 shaft = vec3(1.0, 0.74, 0.46) * acc * fall * uAmt;
        outputColor = vec4(inputColor.rgb + shaft, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        blendFunction: BlendFunction.NORMAL,
        defines: new Map([['SAMPLES', String(samples)]]),
        uniforms: new Map<string, THREE.Uniform>([
          ['uSun', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
          ['uAmt', new THREE.Uniform(0)],
          ['uAspect', new THREE.Uniform(1)],
        ]),
      },
    )
  }
}

/**
 * 色調映射之後的「沖印」：壓下黑位、輕微 S 曲線（在感知空間做），
 * 讓 AgX 的柔和高光保留，但中間調有電影的對比。
 */
class FilmEffect extends Effect {
  constructor() {
    super(
      'FilmEffect',
      /* glsl */ `
      uniform float uBlack; uniform float uCurve;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 s = pow(max(inputColor.rgb, 0.0), vec3(1.0 / 2.2));
        s = clamp((s - uBlack) / (0.985 - uBlack), 0.0, 1.0);
        s = mix(s, s * s * (3.0 - 2.0 * s), uCurve);
        outputColor = vec4(pow(s, vec3(2.2)), inputColor.a);
      }`,
      { uniforms: new Map([['uBlack', new THREE.Uniform(0.08)], ['uCurve', new THREE.Uniform(0.4)]]) },
    )
  }
}
function Film() {
  const effect = useMemo(() => new FilmEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} dispose={null} />
}

const sunDir = SUN.clone().normalize()
const sunTmp = new THREE.Vector3()
const camFwd = new THREE.Vector3()

function SunShafts({ samples }: { samples: number }) {
  const effect = useMemo(() => new SunShaftsEffect(samples), [samples])
  useEffect(() => () => effect.dispose(), [effect])
  useFrame(({ camera, size }) => {
    const u = effect.uniforms
    camera.getWorldDirection(camFwd)
    const facing = camFwd.dot(sunDir)
    sunTmp.copy(camera.position).addScaledVector(sunDir, 1000).project(camera)
    ;(u.get('uSun')!.value as THREE.Vector2).set(sunTmp.x * 0.5 + 0.5, sunTmp.y * 0.5 + 0.5)
    u.get('uAspect')!.value = size.width / size.height
    // 太陽在背後時關掉；越接近直視越強
    u.get('uAmt')!.value = facing > 0.05 ? Math.pow(THREE.MathUtils.smoothstep(facing, 0.05, 0.95), 1.5) * 0.9 : 0
  })
  return <primitive object={effect} dispose={null} />
}

/** 調色＋簡單的眼睛適應：看向太陽時曝光降低，逆光的剪影才壓得下來 */
function Grade() {
  const effect = useMemo(() => new GradeEffect(), [])
  useEffect(() => () => effect.dispose(), [effect])
  useFrame(({ camera }, dt) => {
    camera.getWorldDirection(camFwd)
    const facing = Math.max(0, camFwd.dot(sunDir))
    const want = 1.15 - 0.22 * Math.pow(facing, 2)
    const u = effect.uniforms.get('uExposure')!
    u.value += (want - u.value) * Math.min(1, dt * 1.5)
  })
  return <primitive object={effect} dispose={null} />
}

/**
 * 即時畫面的後製：環境光遮蔽、光束、泛光、調色、AgX 色調映射。
 * 依品質分級：low 不做 AO、光束、景深；景深只在開場與導覽時打開。
 */
export function Effects() {
  const quality = useStore((s) => s.quality)
  const phase = useStore((s) => s.phase)
  const tour = useStore((s) => s.tour)
  const wantDof = quality !== 'low' && (phase !== 'play' || tour >= 0)
  return (
    <EffectComposer multisampling={quality === 'high' && !isTouch ? 4 : 0}>
      {quality !== 'low' ? (
        <N8AO halfRes={quality !== 'high'} quality={quality === 'high' ? 'medium' : 'performance'} aoRadius={1.6} distanceFalloff={0.6} intensity={2.4} color="#1c2230" />
      ) : (
        <></>
      )}
      {wantDof ? <Focus /> : <></>}
      {quality !== 'low' ? <SunShafts samples={quality === 'high' && !isTouch ? 32 : 16} /> : <></>}
      <Bloom mipmapBlur luminanceThreshold={1.8} luminanceSmoothing={0.5} intensity={0.6} />
      <Grade />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <HueSaturation saturation={0.14} />
      <Film />
      <Vignette offset={0.3} darkness={phase === 'play' && tour < 0 ? 0.4 : 0.6} />
    </EffectComposer>
  )
}

/** 景深：對焦點與強度每幀由 Player 寫入 view */
function Focus() {
  const ref = useRef<DepthOfFieldEffect>(null)
  const { camera } = useThree()
  useFrame(() => {
    const e = ref.current
    if (!e || !e.target) return
    e.target.set(view.focus.x, view.focus.y, view.focus.z)
    const d = camera.position.distanceTo(e.target)
    e.cocMaterial.worldFocusRange = Math.max(3, d * 0.9)
    e.bokehScale = view.dof * 3.2
  })
  return <DepthOfField ref={ref} target={[0, 0, 0]} worldFocusRange={8} bokehScale={0} resolutionScale={0.5} />
}

/**
 * 拍照模式：用 GPU 路徑追蹤，把目前畫面算成有真實反射、光線反彈與柔和陰影的照片。
 */
export function PathTrace() {
  const { gl, scene, camera } = useThree()
  const pt = useRef<WebGLPathTracer | null>(null)
  const setSamples = useStore((s) => s.setSamples)
  const last = useRef(0)

  useEffect(() => {
    // 路徑追蹤只支援標準材質：把天空、煙、尺寸框等暫時藏起來
    const hidden: THREE.Object3D[] = []
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      const material = mesh.material as THREE.Material | undefined
      const unsupported = mesh.isMesh && material && !(material as THREE.MeshStandardMaterial).isMeshStandardMaterial
      if ((o.userData.noPathTrace || unsupported || (o as THREE.LineSegments).isLineSegments) && o.visible) {
        hidden.push(o)
        o.visible = false
      }
    })
    const prevBg = scene.background
    const prevEnv = scene.environment
    const prevEnvInt = scene.environmentIntensity
    const prevTM = gl.toneMapping
    const prevExp = gl.toneMappingExposure
    const sky = new GradientEquirectTexture()
    sky.topColor.set('#7fb0ee')
    sky.bottomColor.set('#f5efe2')
    sky.exponent = 2.2
    sky.update()
    scene.background = sky
    scene.environment = sky
    scene.environmentIntensity = 1.7
    gl.toneMapping = THREE.AgXToneMapping
    gl.toneMappingExposure = 1.35

    const tracer = new WebGLPathTracer(gl)
    tracer.bounces = 5
    tracer.filterGlossyFactor = 0.4
    tracer.minSamples = 1
    tracer.renderScale = isTouch ? 0.5 : 1
    tracer.tiles.set(isTouch ? 3 : 2, isTouch ? 3 : 2)
    tracer.fadeDuration = 300
    tracer.setScene(scene, camera)
    pt.current = tracer

    return () => {
      tracer.dispose()
      pt.current = null
      hidden.forEach((o) => (o.visible = true))
      scene.background = prevBg
      scene.environment = prevEnv
      scene.environmentIntensity = prevEnvInt
      gl.toneMapping = prevTM
      gl.toneMappingExposure = prevExp
      sky.dispose()
    }
  }, [gl, scene, camera])

  // priority 1：接手渲染
  useFrame(() => {
    const t = pt.current
    if (!t) return
    t.renderSample()
    const n = Math.floor(t.samples)
    if (n !== last.current) {
      last.current = n
      setSamples(n)
    }
  }, 1)
  return null
}
