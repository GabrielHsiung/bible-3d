/** 已實作的故事章節（key = 章節編號，對應 src/game/chapters.ts） */
import type { StoryChapter } from './types'
import { CHAPTER1 } from './chapter1'
import { CHAPTER2 } from './chapter2'
import { CHAPTER3 } from './chapter3'

export const STORY_CHAPTERS: Record<number, StoryChapter> = { 1: CHAPTER1, 2: CHAPTER2, 3: CHAPTER3 }
