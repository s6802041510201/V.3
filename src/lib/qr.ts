// สร้างคิวอาร์โค้ดในเบราว์เซอร์ ไม่ส่งลิงก์ไปบริการภายนอก
// เป็นคิวอาร์แบบคงที่ (เก็บลิงก์ไว้ในตัวเอง) จึงไม่มีวันหมดอายุ ตราบใดที่ลิงก์ยังเปิดได้
import { encode } from "uqr";

/** พื้นที่ว่างรอบคิวอาร์ 4 ช่อง ตามมาตรฐาน ห้ามตัดออก ไม่อย่างนั้นบางเครื่องสแกนไม่ติด */
const QUIET = 4;
// ใช้สีเข้มบนพื้นขาวเสมอ ไม่เปลี่ยนตามธีมมืด เพราะคิวอาร์กลับสีบางแอปอ่านไม่ได้
export const QR_DARK = "#0f1738";
export const QR_LIGHT = "#ffffff";

/** size = จำนวนช่องต่อด้านรวมขอบว่าง · path = เส้นวาดของช่องสีเข้มทั้งหมด */
export function qrPath(text: string): { size: number; path: string } {
  // ระดับ M กู้ข้อมูลได้ราว 15% เผื่อรอยเปื้อนหรือรอยพับบนกระดาษ
  const { data } = encode(text, { ecc: "M", border: 0 });
  let path = "";
  data.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x++;
      path += `M${start + QUIET} ${y + QUIET}h${x - start + 1}v1H${start + QUIET}z`;
    }
  });
  return { size: data.length + QUIET * 2, path };
}

export function qrSvg(text: string): Blob {
  const { size, path } = qrPath(text);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="1024" height="1024" shape-rendering="crispEdges">` +
    `<path fill="${QR_LIGHT}" d="M0 0h${size}v${size}H0z"/><path fill="${QR_DARK}" d="${path}"/></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

/** ไฟล์ PNG กว้างอย่างน้อย minPx พิกเซล (แต่ละช่องเป็นจำนวนพิกเซลเต็ม ขอบจึงคมไม่เบลอ) */
export async function qrPng(text: string, minPx: number): Promise<Blob> {
  const { size, path } = qrPath(text);
  const scale = Math.ceil(minPx / size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = QR_LIGHT;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.fillStyle = QR_DARK;
  ctx.fill(new Path2D(path));
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** คัดลอกข้อความ คืน false ถ้าเบราว์เซอร์ไม่อนุญาต (เช่น เปิดผ่าน http หรือในแอปบางตัว) */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function isLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.|10\.|192\.168\.)/.test(url);
}
