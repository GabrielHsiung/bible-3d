/**
 * 營地裡會被風吹動的布：帳棚口垂下的門簾、晾曬在繩子上的布。
 * 全部合併成一個網格（1 個 draw call）；每個頂點帶 aN（布面法向）和 aSway（上緣 0、下緣 1），
 * 風與角色推開都在 cloth.ts 的頂點 shader 裡算。
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { campTents } from '../World'
import { smat } from '../../materials'
import { mulberry } from '../../rng'
import { hangingSheet, noise1 } from '../structure/drape'
import { mergeParts, trs, type Part } from '../structure/merge'
import { clothFeel } from './cloth'

/** 晾衣繩的位置（檢查用） */
export const LINES: [number, number, number][] = []

const lin = (hex: string) => new THREE.Color(hex).convertSRGBToLinear()

export function CampCloth({ C }: { C: number }) {
  const built = useMemo(() => {
    const tents = campTents(C)
    const rnd = mulberry(808)
    const sheets: THREE.BufferGeometry[] = []
    const add = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
      g.applyMatrix4(m)
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m)
      const aN = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < aN.length; i += 3) aN.set([n.x, n.y, n.z], i)
      g.setAttribute('aN', new THREE.BufferAttribute(aN, 3))
      sheets.push(g)
    }
    const byDist = [...tents].sort((a, b) => Math.hypot(a.x, a.z * 1.3) - Math.hypot(b.x, b.z * 1.3))
    // 帳棚口的門簾：離會幕最近的 40 頂
    const flapCol = [lin('#3b302a'), lin('#4a3c31'), lin('#2f2824')]
    byDist.slice(0, 40).forEach((t, k) => {
      const w = t.s * (0.8 + rnd() * 0.35)
      const h = 0.4 * 2.3 - 0.04
      const base = flapCol[k % 3]
      const g = hangingSheet({
        width: w,
        height: h,
        colsPerM: 9,
        rows: 6,
        wavelength: 0.3,
        ampTop: 0.01,
        ampBottom: 0.05,
        seed: 100 + k,
        hemNoise: 0.03,
        billow: 0.05,
        color: (x, y) => {
          const stripe = Math.floor(x / 0.6) % 2 ? 0.85 : 1
          const d = Math.pow(Math.max(0, 1 - y / 0.3), 2) * 0.5
          return [base.r * stripe + d * 0.35, base.g * stripe + d * 0.28, base.b * stripe + d * 0.2]
        },
      })
      const end = rnd() < 0.5 ? 1 : -1
      const off = (rnd() - 0.5) * t.s * 0.6
      // 帳棚的局部座標：x 寬 ±s、z 深 ±0.8s，開口在兩端
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(off, 0.4 * 2.3 - 0.02, end * 0.8 * t.s + end * 0.02),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), end > 0 ? 0 : Math.PI),
        new THREE.Vector3(1, 1, 1),
      )
      const world = new THREE.Matrix4().makeRotationY(t.r).setPosition(t.x, 0, t.z).multiply(local)
      add(g, world)
    })

    // 晾衣繩：兩根竿子、一條繩、2–3 塊布
    const poles: Part[] = []
    const ropes: Part[] = []
    const pole = new THREE.CylinderGeometry(0.025, 0.032, 1.9, 6)
    const rope = new THREE.CylinderGeometry(0.006, 0.006, 1, 4, 1, true)
    rope.rotateZ(Math.PI / 2)
    const palette = ['#e6dcc4', '#c9b48e', '#7d5a3e', '#5a6f8c', '#9b4a35', '#d8cfb6'].map(lin)
    let lines = 0
    LINES.length = 0
    for (const t of byDist.slice(4, 120)) {
      if (lines >= 12) break
      if (rnd() < 0.45) continue
      const a = t.r + Math.PI / 2 + (rnd() - 0.5) * 0.5
      const cx = t.x + Math.cos(t.r) * (t.s + 1.6)
      const cz = t.z - Math.sin(t.r) * (t.s + 1.6)
      const L = 2.2 + rnd() * 0.8
      // 不要擋到其他帳棚、院子
      if (Math.abs(cx) < 50 * C + 6 && Math.abs(cz) < 25 * C + 6) continue
      if (tents.some((o) => o !== t && Math.hypot(o.x - cx, o.z - cz) < o.s + L * 0.6 + 0.5)) continue
      lines++
      LINES.push([cx, cz, a])
      const dx = Math.cos(a)
      const dz = -Math.sin(a)
      const top = 1.75
      for (const s of [-1, 1]) poles.push({ geo: pole, matrix: trs([cx + (dx * L * s) / 2, 0.95, cz + (dz * L * s) / 2], [(rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.06]) })
      ropes.push({ geo: rope, matrix: trs([cx, top, cz], [0, a, 0], [L, 1, 1]) })
      let u = -L / 2 + 0.12
      while (u < L / 2 - 0.4) {
        const w = 0.5 + rnd() * 0.45
        if (u + w > L / 2 - 0.08) break
        const h = 0.6 + rnd() * 0.5
        const base = palette[Math.floor(rnd() * palette.length)]
        const stripes = rnd() < 0.4
        const seed = 300 + lines * 10 + Math.floor(u * 10)
        const g = hangingSheet({
          width: w,
          height: h,
          colsPerM: 14,
          rows: 7,
          wavelength: 0.22,
          ampTop: 0.004,
          ampBottom: 0.03,
          seed,
          hemNoise: 0.015,
          billow: 0.04,
          color: (x, y) => {
            const k = stripes && Math.floor((y / h) * 7) % 3 === 0 ? 0.7 : 1
            const n = 0.92 + 0.08 * noise1(x * 5, seed)
            return [base.r * k * n, base.g * k * n, base.b * k * n]
          },
        })
        const m = new THREE.Matrix4().makeRotationY(a).setPosition(cx + dx * (u + w / 2), top - 0.01, cz + dz * (u + w / 2))
        add(g, m)
        u += w + 0.08 + rnd() * 0.15
      }
    }
    const cloth = mergeGeometries(sheets)!
    sheets.forEach((g) => g.dispose())
    const out = { cloth, poles: mergeParts(poles), ropes: mergeParts(ropes) }
    pole.dispose()
    rope.dispose()
    return out
  }, [C])
  const mat = useMemo(
    () => clothFeel(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), { wind: 0.26, push: 0.3, mergedNormal: true }),
    [],
  )
  useEffect(
    () => () => {
      built.cloth.dispose()
      built.poles.dispose()
      built.ropes.dispose()
    },
    [built],
  )
  return (
    <group>
      <mesh geometry={built.cloth} material={mat} castShadow receiveShadow />
      <mesh geometry={built.poles} material={smat.wood} castShadow />
      <mesh geometry={built.ropes} material={smat.rope} />
    </group>
  )
}
