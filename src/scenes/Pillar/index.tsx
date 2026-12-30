/**
 * 雲柱火柱（J-7；民數記 9:15–23）：以色列營地圍繞會幕，雲彩遮蓋帳幕；真正的晝夜循環
 * （日落 → 黃昏雲柱底部透出火光 → 夜間火柱是整個營地的主光源 → 黎明轉回雲），雲彩收上去時吹銀號、拆帳棚、
 * 百姓按次序跟著雲柱起行，雲彩停住就再安營。
 *
 * 場景模組介面：default export 收 SceneProps（src/game/scenes.ts），自己渲染 Canvas、HUD 與經文卡片。
 * 網址：?scene=pillar 直接進入；?hour=21 固定時刻（暫停時間）；?follow 起行時預設「跟著隊伍走」；
 * 截圖：window.__pillarShot(pos, look)、__pillarHour(h)、__pillarJourney(stage, t)、__pillarTotal()。
 */
import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { CUBITS } from '../../data/tabernacle'
import { QUALITY_LOCKED, input, useStore, type Quality } from '../../store'
import { Player } from '../../components/Player'
import { AudioDriver, QualityManager } from '../../experience/Runtime'
import { useShell } from '../../game/shell'
import type { SceneProps } from '../../game/scenes'
import { Camp } from './camp'
import { HERO_FIRE } from './layout'
import { Effects } from './fx'
import { PillarHUD } from './HUD'
import { CloudPass, Halo, PillarCloud, ShadowPatcher } from './pillar'
import { ClockDriver, Lights, Sky } from './sky'
import { MARCH_END, clock, resetClock, shotCam, usePillar, type Journey } from './state'
import { CineCam, FoldingTabernacle, Ground, JourneyDriver, skipJourney, startJourney } from './world'
import { stopRoar } from './audio'
import { setSceneMood, type SceneMood } from '../../game/score'

const NO_FX = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofx')
const DPR: Record<Quality, number> = { high: 1.75, medium: 1.25, low: 1 }
/** 出生點（公尺）：猶大營前排的營火旁，面向西邊的會幕 */
const SPAWN: [number, number] = [HERO_FIRE[0] + 4.2, HERO_FIRE[1] + 1.2]

function ReadySignal({ onReady }: { onReady?: () => void }) {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 3) onReady?.()
  })
  return null
}

function ManualQuality() {
  const quality = useStore((s) => s.quality)
  const setDpr = useThree((s) => s.setDpr)
  useEffect(() => setDpr(Math.min(window.devicePixelRatio || 1, DPR[quality])), [quality, setDpr])
  return null
}

/** 配樂：白日／曠野夜火／起行（src/game/score.ts 依此切換主題；有遲滯，黃昏不會來回跳） */
function MoodDriver() {
  const mood = useRef<SceneMood>('day')
  useFrame(() => {
    const j = usePillar.getState().journey
    let m: SceneMood = mood.current
    if (j === 'lift' || j === 'strike' || j === 'march') m = 'march'
    else if (clock.fire > 0.55) m = 'night'
    else if (clock.fire < 0.35) m = 'day'
    else if (m === 'march') m = clock.fire > 0.45 ? 'night' : 'day'
    if (m !== mood.current) mood.current = m
    setSceneMood(m)
  })
  useEffect(() => () => setSceneMood('day'), [])
  return null
}

const ORDER: Journey[] = ['lift', 'strike', 'march', 'stop', 'pitch']
/** 截圖與除錯用的 window 函式 */
function InfoHook() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__pillarInfo = () => ({ ...gl.info.render })
    w.__pillarShot = (pos: [number, number, number] | null, look: [number, number, number]) => void (shotCam.v = pos ? { pos, look } : null)
    w.__pillarHour = (h: number) => void (clock.h = h)
    // 直接跳到拔營的某一段的第 t 秒（前面幾段的效果一次套上）
    w.__pillarJourney = (stage: Journey, t: number) => {
      const st = usePillar.getState()
      if (st.journey === 'camped') startJourney()
      const i = ORDER.indexOf(stage)
      if (i < 0) return
      clock.lift = 45
      clock.cover = 0
      if (i >= 2) {
        clock.fold = 1
        clock.tabFold = 1
      }
      if (i >= 3) {
        clock.march = MARCH_END
        clock.cloudX = 231
      }
      clock.jt = t
      st.setJourney(stage)
    }
    w.__pillarSkip = () => skipJourney()
    w.__pillarState = () => ({ ...usePillar.getState(), clock: { ...clock } })
    w.__pillarTotal = () => {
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
        const k = im.isInstancedMesh ? im.count : 1
        tris += n * k
        meshes++
      })
      return { tris: Math.round(tris), meshes }
    }
  }, [gl, scene])
  return null
}

export default function PillarScene({ paused, background, onReady }: SceneProps) {
  const quality = useStore((s) => s.quality)
  const cubit = useStore((s) => s.cubit)
  const C = CUBITS[cubit].meters
  const autoQ = useShell((s) => s.save.settings.quality === 'auto') && !QUALITY_LOCKED
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  useState(() => {
    usePillar.getState().reset()
    resetClock()
    shotCam.v = null
    const st = useStore.getState()
    st.setPhase('play')
    st.setTour(-1)
    st.setPhoto(false)
    st.setIndex(false)
    st.setZone('camp')
    st.teleportTo(SPAWN[0] / C, SPAWN[1] / C)
    input.yaw = Math.PI / 2 - 0.12
    input.pitch = -0.12
    return 0
  })
  useEffect(() => () => stopRoar(), [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const sh = useShell.getState()
      if (sh.paused || !sh.inGame) return
      input.keys.add(e.code)
      const st = usePillar.getState()
      if (e.code === 'Space') st.setPlaying(!st.playing)
      if (e.code === 'KeyF') usePillar.setState({ fast: st.fast === 1 ? 6 : st.fast === 6 ? 20 : 1, playing: true })
      if (e.code === 'KeyV') st.setFollow(!st.follow)
      if (e.code === 'KeyG') {
        if (st.journey === 'camped') startJourney()
        else skipJourney()
      }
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
        input.pitch = Math.min(1.25, Math.max(-0.35, input.pitch + (e.clientY - d.y) * 0.004))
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
        camera={{ fov: 52, near: 0.15, far: 20000, position: [SPAWN[0] + 5, 3, SPAWN[1]] }}
      >
        <Suspense fallback={null}>
          <ClockDriver />
          <Sky />
          <Lights />
          <Physics key={cubit} gravity={[0, -9.81, 0]} paused={paused}>
            <Ground />
            <FoldingTabernacle C={C} />
            <Camp C={C} />
            <Player C={C} />
          </Physics>
          <PillarCloud C={C} />
          <Halo />
          <ShadowPatcher />
          <JourneyDriver />
          <CineCam />
          <CloudPass />
          <AudioDriver C={C} />
          {autoQ ? <QualityManager /> : <ManualQuality />}
          {!NO_FX && <Effects />}
          <MoodDriver />
          <ReadySignal onReady={onReady} />
          <InfoHook />
        </Suspense>
      </Canvas>
      {!background && <PillarHUD />}
    </div>
  )
}
