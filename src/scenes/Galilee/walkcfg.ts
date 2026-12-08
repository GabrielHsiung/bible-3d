/**
 * 玩家角色控制器的參數（Player.tsx 與自動可走性測試 test/walk.ts 共用，避免兩邊不一致）。
 */
export const CTRL = {
  offset: 0.06,
  maxSlope: 42,
  minSlide: 55,
  stepH: 0.45,
  stepW: 0.25,
  snap: 0.7,
  /** 膠囊：半高（圓柱部分）、半徑；中心到腳底 */
  capHalf: 0.5,
  capR: 0.3,
  footOff: 0.8,
}
export const WALK = 1.35
export const RUN = 3.6
