/**
 * 希律聖殿（H-1～H-4；第 9 章「十二歲的孩子」、第 11 章「最後的一週」、自由探索）。
 *
 * 場景模組介面：default export 收 SceneProps（src/game/scenes.ts），自己渲染 Canvas、HUD 與經文卡片。
 * 網址 ?scene=herod 可直接進入（見 src/game/scenes.ts）。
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
import { AltarFire, Architecture, Dust, HerodLights, Sanctuary, useBuilt } from './World'
import { Market, People, Treasury } from './life'
import { Crowd } from './crowd'
import { HerodPlayer } from './Player'
import { HerodHUD } from './HUD'
import { useH } from './state'
import { CrowdSound, crowdContext } from './crowd-audio'
import { ALTAR, DG, TUNNEL_N, cx, southZ } from './data'

const NO_FX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
const DPR: Record<Quality, number> = { high: 1.75, medium: 1.25, low: 1 }

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady?.()
  })
  return null
}

/** 效能檢查：window.__herodInfo() 回傳三角形數與 draw call */
/** 效能檢查：window.__herodFrame() 回傳下一個完整畫格（含陰影、後製）的三角形與 draw call */
function FrameMeter() {
  const gl = useThree((s) => s.gl)
  const st = useRef<{ k: number; done: ((v: unknown) => void) | null }>({ k: 0, done: null })
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__herodFrame = () =>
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
    // 效能檢查：場景裡所有可見網格的三角形總數（InstancedMesh 乘上數量；不扣視錐剔除，是上限）
    ;(window as unknown as Record<string, unknown>).__herodTotal = () => {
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
    const w = window as unknown as { __herodInfo: () => unknown; __herodGo: (at: [number, number, number], look: [number, number, number]) => void }
    w.__herodInfo = () => ({ ...gl.info.render })
    // 測試用：傳送到任意位置並看向某點（截圖腳本使用）
    w.__herodGo = (at, look) => useH.getState().go(at, look)
  }, [gl, scene])
  return null
}

function ManualQuality() {
  const quality = useStore((s) => s.quality)
  const setDpr = useThree((s) => s.setDpr)
  useEffect(() => setDpr(Math.min(window.devicePixelRatio || 1, DPR[quality])), [quality, setDpr])
  return null
}

/** 人群聲：共用 AudioContext 啟動後才掛上 */
function CrowdAudio({ paused }: { paused: boolean }) {
  const snd = useRef<CrowdSound | null>(null)
  useEffect(() => () => snd.current?.dispose(), [])
  useFrame((_, dt) => {
    const ctx = crowdContext()
    if (!ctx) return
    if (!snd.current) snd.current = new CrowdSound(ctx)
    const p = input.player
    const muted = useStore.getState().muted
    const vol = paused || muted ? 0 : 0.5 * (useShell.getState().save.settings.sfx ?? 0.8)
    // 外院南半與婦女院人最多
    const density = p.z > 60 || (p.x > 60 && p.x < 160 && Math.abs(p.z) < 40) ? 1 : 0.5
    const tunnel = Math.abs(p.x - DG.x) < DG.half && p.z > TUNNEL_N && p.z < southZ(p.x) && p.y < -1
    snd.current.update(Math.min(dt, 0.1), p, density, tunnel, vol)
  })
  return null
}

function World({ background, chapter }: { background: boolean; chapter?: number }) {
  const built = useBuilt()
  return (
    <>
      <Architecture built={built} />
      <Sanctuary />
      <AltarFire />
      <Treasury />
      <Market />
      <Crowd />
      <Dust count={useStore.getState().quality === 'low' ? 300 : 700} />
      <People chapter={chapter} />
      <HerodPlayer background={background} />
    </>
  )
}

export default function HerodScene({ mode, chapter, paused, background, onReady }: SceneProps) {
  useCodexNear(useH, (s) => s.near, 'her') // K-2 圖鑑：靠近重點就收錄
  const quality = useStore((s) => s.quality)
  const autoQ = useShell((s) => s.save.settings.quality === 'auto') && !QUALITY_LOCKED
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useState(() => {
    useH.getState().reset()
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
      if (e.code === 'KeyC') useH.getState().toggleCutaway()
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
        input.pitch = Math.min(1.25, Math.max(-0.45, input.pitch + (e.clientY - d.y) * 0.004))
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
        camera={{ fov: 52, near: 0.15, far: 5000, position: [-23, -16, 340] }}
      >
        <Suspense fallback={null}>
          <HerodLights />
          <Physics gravity={[0, -9.81, 0]} paused={paused} timeStep="vary">
            <World background={background} chapter={chapter} />
          </Physics>
          {/* 音效：腳步、配樂用共用引擎（以祭壇的位置換算 C），另外加人群聲 */}
          <AudioDriver C={cx(ALTAR.x) / 20} />
          <CrowdAudio paused={paused} />
          {autoQ ? <QualityManager /> : <ManualQuality />}
          {!NO_FX && <Effects />}
          <ReadySignal onReady={onReady} />
          <InfoHook />
          <FrameMeter />
        </Suspense>
      </Canvas>
      {!background && <HerodHUD mode={mode} chapter={chapter} />}
    </div>
  )
}
