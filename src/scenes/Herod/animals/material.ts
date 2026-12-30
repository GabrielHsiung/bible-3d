/**
 * 牲畜的材質：MeshStandardMaterial（頂點色 × 個體色）＋頂點著色器動作。
 * 每個個體一組 aAnim = (步伐相位, 走路 0–1, 低頭 0–1, 種子)；鴿子是 (搧翅相位, 飛 0–1, 啄食 0–1, 種子)。
 * 陰影用同樣變形的深度材質（customDepthMaterial），影子跟著腿和頭動。
 */
import * as THREE from 'three'
import { RIGS, type AnimalKind } from './geo'

const HEAD = /* glsl */ `
attribute float aPart;
attribute vec4 aAnim;
uniform float uTime;
uniform vec4 uLeg;   // hipY, frontZ, backZ, swing
uniform vec4 uNeck;  // xyz 關節, w 低頭角度
uniform vec3 uTail;
uniform vec3 uWing;
uniform vec3 uEar;
uniform float uBird;
uniform vec4 uKnee;  // 前膝 y,z、後飛節 y,z
mat3 aniR; vec3 aniP;
mat3 aniR2; vec3 aniK; float aniBob;
mat3 rX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void animCompute(){
  aniR = mat3(1.); aniP = vec3(0.); aniR2 = mat3(1.); aniK = vec3(0.); aniBob = 0.0;
  float ph = aAnim.x, walk = aAnim.y, graze = aAnim.z, sd = aAnim.w;
  float t = uTime + sd * 37.0;
  if (uBird > 0.5) {
    // 鴿子：翅膀（收起↔搧動）、頭（啄食）、走路時左右晃
    if (aPart > 6.5 && aPart < 8.5) {
      float sx = aPart < 7.5 ? 1.0 : -1.0;
      float flap = sin(ph) * 0.95 + 0.25;
      aniP = vec3(uWing.x * sx, uWing.y, uWing.z);
      aniR = rY(sx * 1.42 * (1.0 - walk)) * rZ(sx * flap * walk + sx * 0.12 * (1.0 - walk));
    } else if (aPart > 4.5 && aPart < 5.5) {
      float pk = graze * max(0.0, sin(t * 4.0)) * 0.9 + (1.0 - graze) * sin(t * 2.3) * 0.08;
      aniP = uNeck.xyz; aniR = rX(pk);
    } else if (aPart > 5.5 && aPart < 6.5) {
      aniP = uTail; aniR = rX(-0.25 * walk);
    }
    return;
  }
  // 走路時身體上下起伏（每步一次）與些微左右晃
  aniBob = walk * (0.5 + 0.5 * cos(ph * 2.0)) * uLeg.x * 0.018;
  if (aPart > 0.5 && aPart < 4.5) {
    bool front = aPart < 2.5;
    // 四拍的側對步（牛羊的慢步）：左後 → 左前 → 右後 → 右前，各差四分之一週期
    float off = aPart == 3.0 ? 0.0 : aPart == 1.0 ? 1.5708 : aPart == 4.0 ? 3.14159 : 4.71239;
    float s = ph + off;
    float a = sin(s) * uLeg.w * walk;
    // 擺動期（腳往前送、sin 遞減）抬腳：前腳腕往後折、後飛節往前折；支撐期伸直
    float lift = max(0.0, -cos(s));
    lift = lift * lift * walk;
    a += front ? -0.12 * graze : 0.0;
    aniP = vec3(0.0, uLeg.x, front ? uLeg.y : uLeg.z);
    aniR = rX(a);
    vec2 k = front ? uKnee.xy : uKnee.zw;
    if (k.x > 0.0) {
      float w = smoothstep(k.x + 0.06 * uLeg.x, k.x - 0.06 * uLeg.x, position.y);
      float bend = (front ? 1.25 : -0.85) * lift * w;
      // 支撐期剛著地時，前腳腕微微往前頂（膝蓋鎖直的樣子）
      bend += front ? -0.06 * walk * max(0.0, cos(s)) * w : 0.0;
      aniK = vec3(0.0, k.x, k.y);
      aniR2 = rX(bend);
    }
  } else if (aPart > 4.5 && aPart < 5.5) {
    // 脖子與頭：吃草時低頭（嚼的時候輕輕上下）、站著時偶爾轉頭、走路時點頭
    float look = sin(t * 0.23) * 0.45 * (1.0 - graze) * (1.0 - walk);
    float chew = graze * sin(t * 6.0) * 0.05;
    float nod = walk * sin(ph * 2.0) * 0.06;
    aniP = uNeck.xyz;
    aniR = rY(look) * rX(graze * uNeck.w + chew + nod);
  } else if (aPart > 5.5 && aPart < 6.5) {
    // 甩尾（牛：大幅左右甩；羊：小擺）
    float sw = sin(t * 2.6) * (0.25 + 0.35 * step(0.6, fract(sd * 7.3 + t * 0.05)));
    aniP = uTail; aniR = rZ(sw) * rX(0.08 * sin(t * 1.3));
  } else if (aPart > 8.5) {
    // 耳朵抖動
    float fl = pow(max(0.0, sin(t * 0.9)), 18.0) * 0.5;
    aniP = uEar; aniR = rX(fl);
  }
}
`

export interface AnimalMaterials {
  material: THREE.MeshStandardMaterial
  depth: THREE.MeshDepthMaterial
  uniforms: { uTime: { value: number } }
}

const cache = new Map<AnimalKind, AnimalMaterials>()

export function animalMaterials(kind: AnimalKind): AnimalMaterials {
  const hit = cache.get(kind)
  if (hit) return hit
  const r = RIGS[kind]
  const uniforms = {
    uTime: { value: 0 },
    uLeg: { value: new THREE.Vector4(r.hipY, r.frontZ, r.backZ, r.swing) },
    uNeck: { value: new THREE.Vector4(r.neck[0], r.neck[1], r.neck[2], r.grazeAngle) },
    uTail: { value: new THREE.Vector3(...r.tail) },
    uWing: { value: new THREE.Vector3(...r.wing) },
    uEar: { value: new THREE.Vector3(...r.ear) },
    uBird: { value: kind === 'dove' ? 1 : 0 },
    uKnee: { value: new THREE.Vector4(...r.knee) },
  }
  const patch = (shader: THREE.WebGLProgramParametersWithUniforms, normals: boolean) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = HEAD + shader.vertexShader
    if (normals) {
      shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  animCompute();\n  objectNormal = aniR * (aniR2 * objectNormal);')
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = aniR2 * (transformed - aniK) + aniK;\n  transformed = aniR * (transformed - aniP) + aniP;\n  transformed.y += aniBob;')
    } else {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  animCompute();\n  transformed = aniR * (transformed - aniP) + aniP;')
    }
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'dove' ? 0.75 : kind === 'ox' ? 0.82 : 0.97, metalness: 0 })
  material.onBeforeCompile = (s) => patch(s, true)
  material.customProgramCacheKey = () => 'herod-animal-' + kind
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (s) => patch(s, false)
  depth.customProgramCacheKey = () => 'herod-animal-depth-' + kind
  const out = { material, depth, uniforms }
  cache.set(kind, out)
  return out
}
