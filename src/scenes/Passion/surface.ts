/**
 * 走道高度（給 NPC、路人、出生點、傳送）：鋪石的街與廣場、古台階路（踏面中點的連線）、石橋、上房外梯與平台、審判台、
 * 油醡洞與墓室的地面；其餘是地形。
 */
import { BEMA, BRIDGE, CAIAPHAS, CAVE, HOUSE, PALACE, PAVE, STEPS, STREET, TOMB, USTAIR, WALL, Y1, YG, YQ, YW, bankY } from './data'
import { groundH } from './terrain'

const inR = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1

export function surfaceY(x: number, z: number): number {
  // 上房樓上（大廳與門外平台）
  if (inR(x, z, HOUSE.x0 + HOUSE.wallT, HOUSE.x1 - HOUSE.wallT, HOUSE.z0 + HOUSE.wallT, HOUSE.z1 - HOUSE.wallT)) return Y1
  if (inR(x, z, USTAIR.landX0, USTAIR.xTop, USTAIR.z0, USTAIR.z1)) return Y1
  // 外梯（踏面中點的連線）
  if (inR(x, z, USTAIR.xTop, USTAIR.xBot, USTAIR.z0, USTAIR.z1)) {
    const t = (USTAIR.xBot - x) / (USTAIR.xBot - USTAIR.xTop)
    const rise = (Y1 - YW - PAVE) / USTAIR.n
    return Math.min(Y1, YW + PAVE + rise * 0.5 + t * (Y1 - YW - PAVE))
  }
  // 審判台與它的台階
  if (inR(x, z, BEMA.x0, BEMA.x1, BEMA.z0, BEMA.z1)) return YW + PAVE + BEMA.h
  // 鋪石的街（含兩個城門洞）、上房前的小院、大祭司的院子、宮前廣場
  if (inR(x, z, WALL.west - WALL.t / 2, WALL.east + WALL.t / 2, STREET.z0, STREET.z1)) return YW + PAVE
  if (inR(x, z, HOUSE.x0, HOUSE.x1 + 4.6, HOUSE.z1, STREET.z0)) return YW + PAVE
  if (inR(x, z, CAIAPHAS.x0, CAIAPHAS.x1, CAIAPHAS.z0, CAIAPHAS.z1)) return YW + PAVE
  if (inR(x, z, PALACE.plaza.x0, PALACE.plaza.x1, PALACE.plaza.z0, PALACE.plaza.z1)) return YW + PAVE
  // 古台階路
  if (inR(x, z, STEPS.x0, STEPS.x1, STEPS.z0, STEPS.z1)) {
    const rise = (YW - bankY(STEPS.x1)) / STEPS.n
    return bankY(x) - rise * 0.5
  }
  // 石橋
  if (inR(x, z, BRIDGE.x0, BRIDGE.x1, BRIDGE.z0, BRIDGE.z1)) return BRIDGE.top
  // 油醡洞、墓前小院與墓室
  if (inR(x, z, CAVE.void.x0, CAVE.void.x1, CAVE.void.z0, CAVE.void.z1)) return YG
  if (inR(x, z, TOMB.room.x0, TOMB.court.x1, TOMB.court.z0, TOMB.court.z1)) return YQ
  return groundH(x, z)
}
