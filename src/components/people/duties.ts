/**
 * J-5 祭司職分與 J-4 獻祭用的小道具（程序幾何，原點在「手上的握點」或物件底部中心，單位公尺）。
 * 銀號（民 10:2）、陳設餅（利 24:5–7）、油瓶、香爐（利 16:12）、經卷、素祭的盤子、銀子、祭司的分。
 * 造型都是推測（經文只記載材料與用途）。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const cache = new Map<string, THREE.BufferGeometry>()
function cached(key: string, make: () => THREE.BufferGeometry) {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)!
}
function merge(list: THREE.BufferGeometry[]) {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)), false)!
  g.computeVertexNormals()
  return g
}
const lathe = (pts: [number, number][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)

let mats: ReturnType<typeof makeMats> | null = null
function makeMats() {
  return {
    silver: new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.28 }),
    gold: new THREE.MeshStandardMaterial({ color: '#e0b04a', metalness: 1, roughness: 0.35 }),
    bronze: new THREE.MeshStandardMaterial({ color: '#b07a4a', metalness: 1, roughness: 0.5 }),
    bread: new THREE.MeshStandardMaterial({ color: '#c99a5c', roughness: 0.85 }),
    flour: new THREE.MeshStandardMaterial({ color: '#f1ebdf', roughness: 1 }),
    clay: new THREE.MeshStandardMaterial({ color: '#a8643e', roughness: 0.9 }),
    oil: new THREE.MeshStandardMaterial({ color: '#7a5a14', roughness: 0.1 }),
    incense: new THREE.MeshStandardMaterial({ color: '#efe3c0', roughness: 0.6 }),
    coals: new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 1, emissive: '#ff7a2a', emissiveIntensity: 1.6 }),
    parchment: new THREE.MeshStandardMaterial({ color: '#d8c49a', roughness: 0.9, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ color: '#6a4a2c', roughness: 0.8 }),
    linen: new THREE.MeshStandardMaterial({ color: '#e9e2d2', roughness: 0.95 }),
    pouch: new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.95 }),
  }
}
export function dutyMats() {
  return (mats ??= makeMats())
}

/** 銀號：沿 +z，約 0.9 公尺，號口朝前 */
export function silverTrumpet() {
  return cached('trumpet', () => {
    const tube = new THREE.CylinderGeometry(0.011, 0.013, 0.78, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.39)
    const bell = lathe([[0.013, 0], [0.02, 0.05], [0.035, 0.09], [0.065, 0.12], [0.068, 0.125]], 18).rotateX(Math.PI / 2).translate(0, 0, 0.78)
    const mouth = lathe([[0.0, 0], [0.018, 0.0], [0.02, 0.012], [0.012, 0.02]], 12).rotateX(-Math.PI / 2).translate(0, 0, 0.0)
    const rings = [0.2, 0.45, 0.66].map((z) => new THREE.TorusGeometry(0.015, 0.004, 6, 14).translate(0, 0, z))
    return merge([tube, bell, mouth, ...rings])
  })
}

/** 一托盤陳設餅（六個一摞，上面放乳香；利 24:6–7） */
export function breadStack() {
  return cached('bread', () => {
    const loaves: THREE.BufferGeometry[] = []
    for (let i = 0; i < 6; i++) loaves.push(new THREE.CylinderGeometry(0.15, 0.16, 0.035, 18).translate(0, 0.03 + i * 0.038, 0))
    return merge(loaves)
  })
}
export function tray() {
  return cached('tray', () => lathe([[0, 0], [0.2, 0], [0.22, 0.012], [0.23, 0.03], [0.215, 0.03], [0.2, 0.012], [0, 0.012]], 24))
}
export function incenseCup() {
  return cached('icup', () => lathe([[0, 0], [0.03, 0], [0.04, 0.03], [0.035, 0.035]], 12))
}

/** 小油瓶（添燈油用） */
export function oilJug() {
  return cached('oiljug', () => lathe([[0, 0], [0.05, 0], [0.07, 0.05], [0.065, 0.1], [0.03, 0.14], [0.022, 0.17], [0.03, 0.18]], 16))
}

/** 香爐（火鼎）：有柄的淺盤，盛著炭火 */
export function censerPan() {
  return cached('censer', () => {
    const pan = lathe([[0, 0], [0.09, 0], [0.11, 0.035], [0.105, 0.04], [0.085, 0.01], [0, 0.01]], 18)
    const handle = new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6).rotateX(Math.PI / 2).translate(0, 0.03, -0.22)
    return merge([pan, handle])
  })
}
export function censerCoals() {
  return cached('coals', () => new THREE.SphereGeometry(0.08, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).translate(0, 0.012, 0))
}

/** 經卷：兩根軸、展開的皮卷 */
export function scroll() {
  return cached('scroll', () => {
    const rods = [-0.13, 0.13].map((x) => merge([new THREE.CylinderGeometry(0.022, 0.022, 0.26, 10), new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6)]).translate(x, 0, 0))
    return merge(rods)
  })
}
export function scrollSheet() {
  return cached('sheet', () => {
    const g = new THREE.PlaneGeometry(0.26, 0.24, 8, 1)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, -0.02 * Math.cos((p.getX(i) / 0.13) * Math.PI * 0.5))
    g.computeVertexNormals()
    return g
  })
}

/** 素祭：陶盤裡的細麵（澆了油），旁邊一小瓶油、幾塊乳香 */
export function grainBowl() {
  return cached('gbowl', () => lathe([[0, 0], [0.12, 0], [0.17, 0.05], [0.19, 0.07], [0.175, 0.072], [0.15, 0.05], [0, 0.03]], 22))
}
export function flourMound() {
  return cached('flour', () => new THREE.SphereGeometry(0.14, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, 0.03, 0))
}
export function frankincense() {
  return cached('frank', () => merge([0, 1, 2, 3, 4].map((i) => new THREE.DodecahedronGeometry(0.018, 0).translate(Math.cos(i * 1.3) * 0.05, 0.085, Math.sin(i * 1.3) * 0.05))))
}

/** 銀子的錢袋與幾塊銀（利 5:15「按聖所的舍客勒」） */
export function pouch() {
  return cached('pouch', () => merge([new THREE.SphereGeometry(0.07, 12, 10).scale(1, 0.8, 1).translate(0, 0.055, 0), new THREE.CylinderGeometry(0.02, 0.035, 0.05, 8).translate(0, 0.12, 0)]))
}
export function silverPieces() {
  return cached('silver', () => merge([0, 1, 2, 3, 4, 5].map((i) => new THREE.CylinderGeometry(0.022, 0.022, 0.006, 12).translate(0.12 + Math.cos(i * 2.2) * 0.04, 0.004 + (i % 3) * 0.006, Math.sin(i * 2.2) * 0.04))))
}

/** 蓋著細麻布的盤子（祭司的分：胸與右腿；不呈現生肉） */
export function coveredPortion() {
  return cached('portion', () => new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.5, 0.8).translate(0, 0.02, 0))
}

/** 放祭物的小木桌 */
export function smallTable() {
  return cached('stable', () => {
    const top = new THREE.BoxGeometry(0.9, 0.05, 0.55).translate(0, 0.72, 0)
    const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.BoxGeometry(0.05, 0.7, 0.05).translate(x * 0.4, 0.35, z * 0.22))
    return merge([top, ...legs])
  })
}
