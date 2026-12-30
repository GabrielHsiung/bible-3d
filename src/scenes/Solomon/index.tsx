/**
 * 所羅門聖殿（G-1～G-3；第 5 章「所羅門建殿」、自由探索）。
 *
 * 場景模組介面：default export 收 SceneProps（src/game/scenes.ts），自己渲染 Canvas、HUD 與經文卡片。
 * 網址 ?scene=solomon 可直接進入。故事系統可用 useS（./state）的 setArk／setCloud 控制約櫃與雲彩（王上 8:6–11）。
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
import { Architecture, Bronzes, Sanctuary, SolomonLights, resetMaterials, useBuilt } from './World'
import { Crowd, People, Sacrifices } from './life'
import { SolomonPlayer } from './Player'
import { SolomonHUD } from './HUD'
import { useS } from './state'
import { DedicationDriver } from './dedication'
import { C } from './data'

const NO_FX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
const DPR: Record<Quality, number> = { high: 1.75, medium: 1.25, low: 1 }

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady?.()
  })
  return null
}

/** 效能檢查：window.__solomonInfo() 回傳三角形數與 draw call */
/** 效能檢查：window.__solomonFrame() 回傳下一個完整畫格（含陰影、後製）的三角形與 draw call */
function FrameMeter() {
  const gl = useThree((s) => s.gl)
  const st = useRef<{ k: number; done: ((v: unknown) => void) | null }>({ k: 0, done: null })
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__solomonFrame = () =>
      new Promise((res) => {
        st.current = { k: 1, done: res }
      })
  }, [])
  useFrame(() => {
    const s = st.current
    if (s.k === 1) {
      gl.info.autoReset = false
      gl.info.reset()
      s.k = 2
    } else if (s.k === 2) {
      const r = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
      gl.info.autoReset = true
      s.k = 0
      s.done?.(r)
    }
  })
  return null
}

function InfoHook() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const w = window as unknown as { __solomonInfo: () => unknown; __solomonTris: () => unknown }
    w.__solomonInfo = () => ({ ...gl.info.render })
    // 效能檢查：場景裡所有可見網格的三角形總數（InstancedMesh 乘上數量；不扣視錐剔除，是上限）
    ;(window as unknown as Record<string, unknown>).__solomonTotal = () => {
      let tris = 0
      let meshes = 0
      const top: [string, number][] = []
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        for (let q: THREE.Object3D | null = m; q; q = q.parent) if (!q.visible) return
        const g = m.geometry
        const n = (g.index ? g.index.count : g.attributes.position.count) / 3
        const k = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1
        tris += n * k
        meshes++
        top.push([(m.material as THREE.Material).type + ':' + (m.name || m.parent?.type || ''), Math.round(n * k)])
      })
      return { tris: Math.round(tris), meshes, top: top.sort((a, b) => b[1] - a[1]).slice(0, 12) }
    }

    // 截圖腳本用：場景狀態（剖面、雲彩、獻殿）
    ;(window as unknown as Record<string, unknown>).__solomonState = useS
    // 每個網格的三角形數（含 InstancedMesh 的數量），由大到小
    w.__solomonTris = () => {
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
  return (
    <>
      <Architecture built={built} />
      <Sanctuary />
      <Bronzes />
      <Crowd />
      <People />
      <Sacrifices />
      <DedicationDriver />
      <SolomonPlayer background={background} />
    </>
  )
}

export default function SolomonScene({ mode, chapter, paused, background, onReady }: SceneProps) {
  useCodexNear(useS, (s) => s.near, 'sol') // K-2 圖鑑：靠近重點就收錄
  const quality = useStore((s) => s.quality)
  const autoQ = useShell((s) => s.save.settings.quality === 'auto') && !QUALITY_LOCKED
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useState(() => {
    useS.getState().reset()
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
      if (e.code === 'KeyC') useS.getState().toggleCutaway()
      if (e.code === 'KeyG') useS.getState().startDed()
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
        camera={{ fov: 52, near: 0.15, far: 5000, position: [28, -6, 275] }}
      >
        <Suspense fallback={null}>
          <SolomonLights />
          <Physics gravity={[0, -9.81, 0]} paused={paused} timeStep="vary">
            <World background={background} />
          </Physics>
          {/* 音效：腳步、配樂用共用引擎 */}
          <AudioDriver C={C} />
          {autoQ ? <QualityManager /> : <ManualQuality />}
          {!NO_FX && <Effects />}
          <ReadySignal onReady={onReady} />
          <InfoHook />
          <FrameMeter />
        </Suspense>
      </Canvas>
      {!background && <SolomonHUD mode={mode} chapter={chapter} />}
    </div>
  )
}
