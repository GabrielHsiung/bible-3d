/**
 * 後製：AO（N8AO，low 關閉）→ 曝光與調色（夜裡偏藍、火光保持暖）→ 光束（從火柱或太陽往外的放射模糊）→ Bloom → AgX → 暗角。
 */
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { Effect, EffectAttribute, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useStore } from '../../store'
import { clock } from './state'
import { PILLAR } from './pillar'

const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

class Grade extends Effect {
  constructor() {
    super(
      'PillarGrade',
      /* glsl */ `
      uniform float uExposure; uniform float uDay;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = inputColor.rgb * uExposure;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // 夜：暗部偏冷藍（Purkinje），亮的火光保持暖色
        float night = 1.0 - uDay;
        vec3 cool = l * vec3(0.55, 0.75, 1.25);
        float k = night * (1.0 - smoothstep(0.02, 0.35, l)) * 0.55;
        c = mix(c, cool, k);
        float warm = smoothstep(0.05, 0.6, l) * step(c.b * 1.6, c.r);
        float sat = mix(1.06, 0.95, night) + night * warm * 0.35;
        c = mix(vec3(l), c, sat);
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`,
      { uniforms: new Map([['uExposure', new THREE.Uniform(1)], ['uDay', new THREE.Uniform(1)]]) },
    )
  }
}

class Rays extends Effect {
  constructor(n: number) {
    super(
      'PillarRays',
      /* glsl */ `
      uniform vec2 uLight; uniform float uStr; uniform vec3 uTint; uniform float uThr;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        if (uStr < 0.001) { outputColor = inputColor; return; }
        vec2 d = (uLight - uv) * (0.92 / float(${n}));
        float j = fract(sin(dot(uv * 913.0, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 p = uv + d * j;
        float decay = 1.0;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < ${n}; i++){
          p += d;
          vec3 s = texture2D(inputBuffer, clamp(p, 0.001, 0.999)).rgb;
          float l = max(max(s.r, s.g), s.b);
          acc += s * smoothstep(uThr, uThr * 2.5, l) * decay;
          decay *= 0.955;
        }
        outputColor = vec4(inputColor.rgb + acc * uTint * (uStr / float(${n})), inputColor.a);
      }`,
      { uniforms: new Map<string, THREE.Uniform>([['uLight', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))], ['uStr', new THREE.Uniform(0)], ['uTint', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['uThr', new THREE.Uniform(1.5)]]), attributes: EffectAttribute.CONVOLUTION },
    )
  }
}

const tmp = new THREE.Vector3()
const fwd = new THREE.Vector3()
function GradeFx({ n }: { n: number }) {
  const grade = useMemo(() => new Grade(), [])
  const rays = useMemo(() => new Rays(n), [n])
  useEffect(
    () => () => {
      grade.dispose()
      rays.dispose()
    },
    [grade, rays],
  )
  useFrame(({ camera }) => {
    grade.uniforms.get('uExposure')!.value = clock.exposure
    grade.uniforms.get('uDay')!.value = clock.day
    // 光束的來源：夜裡是火柱的中段；白天是太陽（被雲柱遮住時從邊緣透出來）
    const night = clock.fire
    let str = 0
    const tint = rays.uniforms.get('uTint')!.value as THREE.Color
    camera.getWorldDirection(fwd)
    if (night > 0.05) {
      tmp.set(PILLAR.x + clock.cloudX, 120 + clock.lift, PILLAR.z)
      const facing = tmp.clone().sub(camera.position).normalize().dot(fwd)
      tmp.project(camera)
      str = night * 0.45 * THREE.MathUtils.smoothstep(facing, 0.1, 0.5)
      tint.setRGB(1.0, 0.62, 0.32)
      rays.uniforms.get('uThr')!.value = 3.0
    } else {
      tmp.set(clock.sun[0], clock.sun[1], clock.sun[2]).multiplyScalar(5000).add(camera.position)
      const facing = fwd.dot(tmp.clone().sub(camera.position).normalize())
      tmp.project(camera)
      str = clock.day * 0.6 * THREE.MathUtils.smoothstep(facing, 0.3, 0.75) * (clock.sun[1] > 0 ? 1 : 0)
      tint.setRGB(1.0, 0.86, 0.66)
      rays.uniforms.get('uThr')!.value = 3.5
    }
    ;(rays.uniforms.get('uLight')!.value as THREE.Vector2).set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5)
    rays.uniforms.get('uStr')!.value = str
  })
  return (
    <>
      <primitive object={grade} dispose={null} />
      <primitive object={rays} dispose={null} />
    </>
  )
}

export function Effects() {
  const quality = useStore((s) => s.quality)
  return (
    <EffectComposer multisampling={quality === 'high' && !isTouch ? 4 : 0}>
      {quality !== 'low' ? <N8AO halfRes={quality !== 'high'} quality={quality === 'high' ? 'medium' : 'performance'} aoRadius={1.6} distanceFalloff={0.6} intensity={1.8} color="#0c0a08" /> : <></>}
      <GradeFx n={quality === 'high' ? 28 : quality === 'medium' ? 18 : 10} />
      <Bloom mipmapBlur luminanceThreshold={1.3} luminanceSmoothing={0.35} intensity={0.65} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.3} darkness={0.45} />
    </EffectComposer>
  )
}
