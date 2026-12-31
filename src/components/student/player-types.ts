import type { ClipState } from "@/lib/clip-bridge";

export type PlayerState = ClipState;
/** คำสั่งที่แถบปุ่มส่งให้จอ ใช้ชุดเดียวกันทั้งคลิป .html และวิดีโอ .mp4 */
export type StageHandle = {
  toggle: () => void;
  /** ข้ามไปวินาทีนี้ play = เล่นต่อทันที (กดจากรายการบท) */
  seek: (time: number, play?: boolean) => void;
  setSubs: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setTall: (on: boolean) => void;
};
