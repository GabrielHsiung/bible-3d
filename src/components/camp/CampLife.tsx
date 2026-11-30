import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { linenMaps } from '../../pbr'
import { useStore } from '../../store'
import { campLayout, type Prop } from './layout'

/**
 * 營地的生活密度：火塘、陶罐、柴堆、晾布、地毯、羊圈與羊。
 * 每一類是一個 InstancedMesh（共約 10 個 draw call）；幾何全部程序生成。
 */

/** 幫幾何加上單一頂點色（合併前用） */
function tint(g: THREE.BufferGeometry, hex: string, jitter = 0, seed = 1) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const j = 1 + (Math.sin(i * 12.9898 + seed * 78.233) * 0.5) * jitter
    arr[i * 3] = c.r * j
    arr[i * 3 + 1] = c.g * j
    arr[i * 3 + 2] = c.b * j
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return g
}
const plain = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)
function merge(parts: THREE.BufferGeometry[]) {
  const ps = parts.map((p) => {
    const q = plain(p)
    q.deleteAttribute('uv')
    return q
  })
  const m = mergeGeometries(ps)!
  m.computeVertexNormals()
  return m
}

/** 陶罐：車床輪廓（球腹、窄頸、外翻口） */
function jarGeometry() {
  const pts: THREE.Vector2[] = []
  const prof: [number, number][] = [
    [0.0, 0],
    [0.09, 0],
    [0.17, 0.08],
    [0.21, 0.2],
    [0.2, 0.33],
    [0.14, 0.44],
    [0.075, 0.5],
    [0.07, 0.56],
    [0.1, 0.6],
    [0.085, 0.61],
  ]
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y))
  const g = new THREE.LatheGeometry(pts, 8)
  // 把手
  const h = new THREE.TorusGeometry(0.06, 0.014, 3, 5, Math.PI)
  h.rotateZ(-Math.PI / 2)
  h.translate(0.15, 0.44, 0)
  return merge([tint(g, '#ffffff'), tint(h, '#ffffff')])
}

/** 火塘：一圈石頭、燒黑的地、幾根柴 */
function fireGeometry() {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const s = new THREE.DodecahedronGeometry(0.13 + (i % 3) * 0.03, 0)
    s.scale(1.2, 0.75, 1)
    s.rotateY(a * 2.3)
    s.translate(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5)
    parts.push(tint(s, '#8c7a68', 0.4, i))
  }
  const ash = new THREE.CircleGeometry(0.46, 12)
  ash.rotateX(-Math.PI / 2)
  ash.translate(0, 0.015, 0)
  parts.push(tint(ash, '#2a2420', 0.2))
  for (let i = 0; i < 4; i++) {
    const l = new THREE.CylinderGeometry(0.035, 0.04, 0.7, 5)
    l.rotateZ(Math.PI / 2 - 0.35)
    l.translate(-0.18, 0.1, 0)
    l.rotateY((i / 4) * Math.PI * 2 + 0.4)
    parts.push(tint(l, i % 2 ? '#3a2a1e' : '#4a3626', 0.2, i))
  }
  return merge(parts)
}

/** 柴堆：交錯堆疊的枯枝 */
function woodGeometry() {
  const parts: THREE.BufferGeometry[] = []
  let k = 0
  for (let layer = 0; layer < 4; layer++) {
    const n = 5 - layer
    for (let i = 0; i < n; i++, k++) {
      const len = 1.1 + Math.sin(k * 3.7) * 0.25
      const l = new THREE.CylinderGeometry(0.045, 0.055, len, 6)
      l.rotateZ(Math.PI / 2)
      l.rotateY(Math.sin(k * 5.1) * 0.15)
      l.translate(Math.sin(k * 2.3) * 0.08, 0.05 + layer * 0.085, (i - (n - 1) / 2) * 0.1)
      parts.push(tint(l, k % 3 ? '#6b5038' : '#857055', 0.25, k))
    }
  }
  return merge(parts)
}

/** 晾布架：兩根叉柱＋繩 */
function rackGeometry() {
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1.6, 1.6]) {
    const p = new THREE.CylinderGeometry(0.03, 0.04, 1.75, 5)
    p.translate(0, 0.875, s)
    parts.push(tint(p, '#5c4632', 0.2))
  }
  const rope = new THREE.CylinderGeometry(0.008, 0.008, 3.2, 3)
  rope.rotateX(Math.PI / 2)
  rope.translate(0, 1.7, 0)
  parts.push(tint(rope, '#9a8a6a'))
  return merge(parts)
}

/** 布：從繩子垂下，邊緣稍微捲起；風在頂點 shader 裡吹 */
function clothGeometry() {
  const g = new THREE.PlaneGeometry(0.8, 1.1, 6, 8)
  g.translate(0, -0.55, 0)
  g.rotateY(Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    const y = pos.getY(i)
    pos.setX(i, Math.sin(z * 4.0) * 0.04 + Math.sin(y * 6 + z * 3) * 0.015)
  }
  g.translate(0, 1.7, 0)
  g.computeVertexNormals()
  return g
}

/** 羊：毛茸茸的身體、黑臉、四條腿 */
function sheepGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const body = new THREE.IcosahedronGeometry(0.33, 1)
  body.scale(1.35, 0.95, 0.95)
  body.translate(0, 0.58, 0)
  parts.push(tint(body, '#e8dfcf', 0.12))
  const head = new THREE.IcosahedronGeometry(0.13, 1)
  head.scale(1.35, 1, 0.9)
  head.translate(0.5, 0.68, 0)
  parts.push(tint(head, '#3a302a', 0.1))
  for (const [x, z] of [
    [0.25, 0.14],
    [0.25, -0.14],
    [-0.25, 0.14],
    [-0.25, -0.14],
  ]) {
    const leg = new THREE.CylinderGeometry(0.035, 0.03, 0.4, 4)
    leg.translate(x, 0.2, z)
    parts.push(tint(leg, '#3a302a'))
  }
  return merge(parts)
}

/** 羊圈：低矮的石牆圍一圈（留一個口）＋荊棘枝 */
function penGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const N = 34
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    if (a > 0.1 && a < 0.55) continue // 入口
    const s = new THREE.DodecahedronGeometry(0.16 + ((i * 7) % 5) * 0.025, 0)
    s.scale(1.4, 0.9, 1)
    s.rotateY(a)
    s.translate(Math.cos(a), 0.1, Math.sin(a))
    parts.push(tint(s, '#9a8670', 0.35, i))
    if (i % 2 === 0) {
      const s2 = new THREE.DodecahedronGeometry(0.13, 0)
      s2.translate(Math.cos(a + 0.05) * 0.99, 0.3, Math.sin(a + 0.05) * 0.99)
      parts.push(tint(s2, '#8a7660', 0.3, i + 50))
    }
    if (i % 3 === 0) {
      const br = new THREE.ConeGeometry(0.16, 0.55, 4)
      br.translate(Math.cos(a) * 1.02, 0.55, Math.sin(a) * 1.02)
      parts.push(tint(br, '#5a4a32', 0.3, i))
    }
  }
  // 石頭位置是單位圓：實例縮放時只放大 xz
  return merge(parts)
}

/** 道具的佈置半徑（公尺）：更遠的地方已經沉在霧裡 */
export const CAMP_RADIUS = { high: 150, medium: 130, low: 100 } as const

const JAR_COLORS = ['#a8613d', '#b97a4f', '#8f5236', '#c79a6c', '#7a4a33']
const RUG_COLORS = ['#7a2e24', '#4b2f5e', '#2f3f63', '#8a5a2a', '#6a3a2a', '#3a4a3a']
const CLOTH_COLORS = ['#efe6d2', '#e6dcc4', '#d9c9a8', '#7b2f2a', '#3b4f78', '#5b3a6e', '#c7a35a']

function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, items: Prop[], scale: (p: Prop) => [number, number, number], colors?: string[], yOff = 0) {
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const c = new THREE.Color()
    items.forEach((p, i) => {
      m4.compose(new THREE.Vector3(p.x, yOff, p.z), q.setFromAxisAngle(up, p.r), new THREE.Vector3(...scale(p)))
      m.setMatrixAt(i, m4)
      if (colors) {
        c.set(colors[Math.floor(p.c * colors.length) % colors.length])
        // 曬褪色、深淺不一
        c.multiplyScalar(0.85 + ((p.c * 97) % 1) * 0.3)
        m.setColorAt(i, c)
      }
    })
    m.count = items.length
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [ref, items, scale, colors, yOff])
}

const sJar = (p: Prop): [number, number, number] => [p.s, p.s * (0.9 + p.c * 0.4), p.s]
const sUni = (p: Prop): [number, number, number] => [p.s, p.s, p.s]
const sPen = (p: Prop): [number, number, number] => [p.s, 1, p.s]
const sRug = (p: Prop): [number, number, number] => [p.s * 1.6, 1, p.s]

export function CampLife({ C }: { C: number }) {
  const quality = useStore((s) => s.quality)
  const L = useMemo(() => campLayout(C, CAMP_RADIUS[quality]), [C, quality])
  const geo = useMemo(
    () => ({
      jar: jarGeometry(),
      fire: fireGeometry(),
      wood: woodGeometry(),
      rack: rackGeometry(),
      cloth: clothGeometry(),
      sheep: sheepGeometry(),
      pen: penGeometry(),
      rug: (() => {
        const g = new THREE.PlaneGeometry(1.6, 1, 1, 1)
        g.rotateX(-Math.PI / 2)
        g.translate(0, 0.012, 0)
        return g
      })(),
      ember: (() => {
        const g = new THREE.IcosahedronGeometry(0.22, 1)
        g.scale(1, 0.35, 1)
        g.translate(0, 0.05, 0)
        return g
      })(),
    }),
    [],
  )
  const mats = useMemo(() => {
    const vc = (rough: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough })
    const linen = linenMaps([1, 1])
    // 布在風裡擺動：底部擺得多、頂端固定在繩上
    const cloth = new THREE.MeshStandardMaterial({ normalMap: linen.normalMap, roughness: 0.95, side: THREE.DoubleSide })
    const time = { value: 0 }
    cloth.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float hang = clamp(1.7 - transformed.y, 0.0, 1.2);
          float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
          transformed.x += (sin(uTime * 1.7 + ph + transformed.z * 2.0) * 0.09 + 0.06) * hang * hang;`,
        )
    }
    // 陶罐：素燒陶
    const jar = new THREE.MeshStandardMaterial({ roughness: 0.92 })
    const rug = new THREE.MeshStandardMaterial({ normalMap: linen.normalMap, roughness: 1 })
    rug.onBeforeCompile = (sh) => {
      // 地毯上的條紋（貝都因織紋）
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRugUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRugUv = uv;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vRugUv;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float st = step(0.5, fract(vRugUv.x * 7.0)) * 0.25 + step(0.85, fract(vRugUv.x * 3.5)) * 0.5;
          float edge = step(vRugUv.y, 0.08) + step(0.92, vRugUv.y);
          diffuseColor.rgb *= mix(1.0 - st * 0.45, 1.25, clamp(edge, 0.0, 1.0));`,
        )
    }
    const ember = new THREE.MeshStandardMaterial({ color: '#1a0e08', emissive: '#ff5a1a', emissiveIntensity: 3.2, roughness: 1 })
    return { vc: vc(1), stone: vc(0.95), cloth, jar, rug, ember, time }
  }, [])
  useFrame(({ clock }) => {
    mats.time.value = clock.elapsedTime
    // 炭火呼吸般的閃爍
    mats.ember.emissiveIntensity = 2.6 + Math.sin(clock.elapsedTime * 3.1) * 0.5 + Math.sin(clock.elapsedTime * 7.3) * 0.3
  })

  const jar = useRef<THREE.InstancedMesh>(null)
  const fire = useRef<THREE.InstancedMesh>(null)
  const ember = useRef<THREE.InstancedMesh>(null)
  const wood = useRef<THREE.InstancedMesh>(null)
  const rack = useRef<THREE.InstancedMesh>(null)
  const cloth = useRef<THREE.InstancedMesh>(null)
  const rug = useRef<THREE.InstancedMesh>(null)
  const pen = useRef<THREE.InstancedMesh>(null)
  const sheep = useRef<THREE.InstancedMesh>(null)
  useInstances(jar, L.jars, sJar, JAR_COLORS)
  useInstances(fire, L.fires, sUni)
  useInstances(ember, L.fires, sUni)
  useInstances(wood, L.wood, sUni)
  useInstances(rack, L.racks, sUni)
  useInstances(cloth, L.cloths, sJar, CLOTH_COLORS)
  useInstances(rug, L.rugs, sRug, RUG_COLORS)
  useInstances(pen, L.pens, sPen)
  useInstances(sheep, L.sheep, sUni, ['#ffffff', '#f2ece0', '#d8cbb4', '#5a4a3e'])
  const shadow = quality === 'high'
  if (typeof location !== 'undefined' && location.search.includes('stats')) {
    const tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3
    console.log('[stats] camp', JSON.stringify({ jars: [L.jars.length, tri(geo.jar)], fires: [L.fires.length, tri(geo.fire)], wood: [L.wood.length, tri(geo.wood)], cloth: [L.cloths.length, tri(geo.cloth)], sheep: [L.sheep.length, tri(geo.sheep)], pens: [L.pens.length, tri(geo.pen)], racks: L.racks.length, rugs: L.rugs.length }))
  }
  return (
    <group>
      <instancedMesh ref={jar} args={[geo.jar, mats.jar, L.jars.length]} castShadow={shadow} receiveShadow />
      <instancedMesh ref={fire} args={[geo.fire, mats.stone, L.fires.length]} receiveShadow />
      <instancedMesh ref={ember} args={[geo.ember, mats.ember, L.fires.length]} />
      <instancedMesh ref={wood} args={[geo.wood, mats.vc, L.wood.length]} castShadow={shadow} receiveShadow />
      <instancedMesh ref={rack} args={[geo.rack, mats.vc, L.racks.length]} castShadow={shadow} />
      <instancedMesh ref={cloth} args={[geo.cloth, mats.cloth, L.cloths.length]} castShadow={shadow} receiveShadow />
      <instancedMesh ref={rug} args={[geo.rug, mats.rug, L.rugs.length]} receiveShadow />
      <instancedMesh ref={pen} args={[geo.pen, mats.stone, L.pens.length]} castShadow={shadow} receiveShadow />
      <instancedMesh ref={sheep} args={[geo.sheep, mats.vc, L.sheep.length]} castShadow={shadow} receiveShadow />
    </group>
  )
}
