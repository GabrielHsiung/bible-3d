/**
 * 加利利（I-1～I-3；第 10 章「加利利的春天」、自由探索）：迦百農（主場景）、加利利海、拿撒勒（壓縮距離的小區）。
 *
 * 場景模組介面：default export 收 SceneProps（src/game/scenes.ts），自己渲染 Canvas、HUD 與經文卡片。
 * 網址 ?scene=galilee 可直接進入；window.__galileeGo(at, look) 可傳送（截圖腳本用）。
 * 可走性測試：node src/scenes/Galilee/test/run-walk.mjs
 */
import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { QUALITY_LOCKED, input, useStore, type Quality } from '../../store'
import { Effects } from '../../components/Render'
import { AudioDriver, QualityManager } from '../../experience/Runtime'
import { useShell } from '../../game/shell'
import { useCodexNear } from '../../game/codex'
import type { SceneProps } from '../../game/scenes'
import { Architecture, GalileeLights, Lake, Mist, Motes, resetMaterials, useBuilt } from './World'
import { Animals, Boats, People, ShoreCasters } from './life'
import { Crowd } from './crowd'
import { GalileePlayer } from './Player'
import { GalileeHUD } from './HUD'
import { useG } from './state'

const NO_FX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
const DPR: Record<Quality, number> = { high: 1.75, medium: 1.25, low: 1 }

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady?.()
  })
  return null
}

/** 效能檢查：window.__galileeInfo() 回傳三角形數與 draw call */
function InfoHook() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const w = window as unknown as { __galileeInfo: () => unknown; __galileeTris: () => unknown }
    w.__galileeInfo = () => ({ ...gl.info.render })
    ;(window as unknown as { __galileeGo: (at: [number, number, number], look: [number, number, number]) => void }).__galileeGo = (at, look) => useG.getState().go(at, look)
    // 每個網格的三角形數（含 InstancedMesh 的數量），由大到小
    w.__galileeTris = () => {
      const out: [string, number, boolean][] = []
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || !m.visible) return
        const g = m.geometry
        const n = (g.index ? g.index.count : g.attributes.position.count) / 3
        const k = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1
        out.push([(m.material as THREE.Material).type + ':' + (m.parent?.type ?? ''), Math.round(n * k), m.castShadow])
      })
      return out.sort((a, b) => b[1] - a[1]).slice(0, 14)
    }
    // 全部可見網格的三角形總數與網格數（估計 draw call；不含陰影與後製）
    ;(window as unknown as { __galileeTotal: () => unknown }).__galileeTotal = () => {
      let tris = 0
      let meshes = 0
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh || !m.visible) return
        let v: THREE.Object3D | null = m
        while (v) {
          if (!v.visible) return
          v = v.parent
        }
        const g = m.geometry
        const n = (g.index ? g.index.count : g.attributes.position.count) / 3
        const k = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1
        tris += n * k
        meshes++
      })
      return { tris: Math.round(tris), meshes }
    }
  }, [gl, scene])
  return null
}

function ManualQuality() {
  const quality = useStore((s) => s.quality)
  const setDpr = useThree((s) => s.setDpr)
  useEffect(() => setDpr(Math.min(window.devicePixelRatio || 1, DPR[quality])), [quality, setDpr])
  return null
}

function World({ background }: { background: boolean }) {
  const built = useBuilt()
  const quality = useStore((s) => s.quality)
  return (
    <>
      <Architecture built={built} />
      <Lake />
      <Mist />
      <Boats />
      <ShoreCasters />
      <Animals />
      <Crowd />
      <People built={built} />
      <Motes count={quality === 'low' ? 200 : 500} />
      <GalileePlayer background={background} />
    </>
  )
}

export default function GalileeScene({ mode, chapter, paused, background, onReady }: SceneProps) {
  useCodexNear(useG, (s) => s.near, 'gal') // K-2 圖鑑：靠近重點就收錄
  const quality = useStore((s) => s.quality)
  const autoQ = useShell((s) => s.save.settings.quality === 'auto') && !QUALITY_LOCKED
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useState(() => {
    useG.getState().reset()
    resetMaterials()
    // 共用的後製（Effects）依 phase 決定景深；這個場景直接進入操控
    const st = useStore.getState()
    st.setPhase('play')
    st.setTour(-1)
    st.setPhoto(false)
    st.setZone('camp')
    return 0
  })

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const sh = useShell.getState()
      if (sh.paused || !sh.inGame) return
      input.keys.add(e.code)
      if (e.code === 'KeyC') useG.getState().toggleCutaway()
    }
    const up = (e: KeyboardEvent) => input.keys.delete(e.code)
    const blur = () => input.keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  return (
    <div
      className="stage"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.ui') || paused || background) return
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        input.yaw -= (e.clientX - d.x) * 0.006
        input.pitch = Math.min(1.25, Math.max(-0.2, input.pitch + (e.clientY - d.y) * 0.004))
        d.x = e.clientX
        d.y = e.clientY
        input.lastLook = performance.now()
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Canvas
        shadows
        frameloop={paused ? 'never' : 'always'}
        dpr={[1, quality === 'high' ? 1.75 : 1.25]}
        gl={{ toneMapping: NO_FX ? THREE.AgXToneMapping : THREE.NoToneMapping, preserveDrawingBuffer: true, antialias: false }}
        camera={{ fov: 52, near: 0.2, far: 25000, position: [0, 3, 4] }}
      >
        <Suspense fallback={null}>
          <GalileeLights />
          <Physics gravity={[0, -9.81, 0]} paused={paused} timeStep="vary">
            <World background={background} />
          </Physics>
          {/* 音效：腳步、配樂用共用引擎 */}
          <AudioDriver C={0.5} />
          {autoQ ? <QualityManager /> : <ManualQuality />}
          {!NO_FX && <Effects />}
          <ReadySignal onReady={onReady} />
          <InfoHook />
        </Suspense>
      </Canvas>
      {!background && <GalileeHUD mode={mode} chapter={chapter} />}
    </div>
  )
}
