/**
 * 最後一週路線（I-4；第 11 章「最後的一週」、自由探索）：上房 → 汲淪溪 → 客西馬尼 → 各各他 → 園中的空墳墓。
 *
 * 場景模組介面：default export 收 SceneProps（src/game/scenes.ts），自己渲染 Canvas、HUD 與經文卡片。
 * 網址 ?scene=passion 可直接進入；?tod=night／dawn 固定時刻；window.__passionGo(at, look) 可傳送（截圖腳本用）。
 * 可走性測試：node src/scenes/Passion/test/run-walk.mjs
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { QUALITY_LOCKED, input, useStore, type Quality } from '../../store'
import { AudioDriver, QualityManager } from '../../experience/Runtime'
import { useShell } from '../../game/shell'
import type { SceneProps } from '../../game/scenes'
import { Architecture, resetMaterials, useBuilt } from './World'
import { Flames, LightPool, PassionEffects, PassionLights, PassionSky, Sparks, TodDriver } from './fx'
import { Animals, BAND_TORCHES, People, campFires } from './life'
import { Crowd } from './crowd'
import { PassionPlayer } from './Player'
import { PassionHUD } from './HUD'
import { resetTod, shotCam, useP, type TodMode } from './state'

const NO_FX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
const DPR: Record<Quality, number> = { high: 1.75, medium: 1.25, low: 1 }

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady?.()
  })
  return null
}

/** 效能檢查：window.__passionInfo() 回傳 draw call；__passionTotal() 回傳可見三角形總數 */
function InfoHook() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__passionInfo = () => ({ ...gl.info.render })
    w.__passionGo = (at: [number, number, number], look: [number, number, number]) => useP.getState().go(at, look)
    w.__passionTod = (m: TodMode) => useP.getState().setTodMode(m)
    w.__passionShot = (pos: [number, number, number] | null, look: [number, number, number]) => void (shotCam.v = pos ? { pos, look } : null)
    w.__passionTotal = () => {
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
        const im = m as unknown as THREE.InstancedMesh
        const ig = g as THREE.InstancedBufferGeometry
        const k = im.isInstancedMesh ? im.count : ig.isInstancedBufferGeometry ? ig.instanceCount : 1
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
  const camps = useMemo(() => campFires(built), [built])
  return (
    <>
      <Architecture built={built} />
      <Flames flames={built.parts.flames} dyn={BAND_TORCHES} />
      <Sparks sparks={built.parts.sparks} />
      <LightPool lights={built.parts.lights} dyn={BAND_TORCHES} />
      <Animals />
      <Crowd camps={camps} />
      <People built={built} />
      <PassionPlayer background={background} />
    </>
  )
}

const TOD_NEXT: Record<TodMode, TodMode> = { auto: 'night', night: 'dawn', dawn: 'auto' }

export default function PassionScene({ mode, chapter, paused, background, onReady }: SceneProps) {
  const quality = useStore((s) => s.quality)
  const autoQ = useShell((s) => s.save.settings.quality === 'auto') && !QUALITY_LOCKED
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useState(() => {
    useP.getState().reset()
    resetTod()
    shotCam.v = null
    resetMaterials()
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
      if (e.code === 'KeyC') useP.getState().toggleCutaway()
      if (e.code === 'KeyT') useP.getState().setTodMode(TOD_NEXT[useP.getState().todMode])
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
        camera={{ fov: 52, near: 0.15, far: 20000, position: [0, 3, 4] }}
      >
        <Suspense fallback={null}>
          <TodDriver />
          <PassionSky />
          <PassionLights />
          <Physics gravity={[0, -9.81, 0]} paused={paused} timeStep="vary">
            <World background={background} />
          </Physics>
          <AudioDriver C={0.5} />
          {autoQ ? <QualityManager /> : <ManualQuality />}
          {!NO_FX && <PassionEffects />}
          <ReadySignal onReady={onReady} />
          <InfoHook />
        </Suspense>
      </Canvas>
      {!background && <PassionHUD mode={mode} chapter={chapter} />}
    </div>
  )
}
