import "server-only";
// ที่อยู่จริงของเว็บ ใช้กับลิงก์ที่แชร์ คิวอาร์โค้ด และภาพตัวอย่างลิงก์
// ลำดับที่ใช้: NEXT_PUBLIC_SITE_URL ที่ตั้งเอง -> โดเมนหลักที่ Vercel บอกมา -> localhost (ตอนพัฒนา)

/** ที่อยู่ที่เปิดได้เฉพาะในเครื่องหรือวง LAN เดียวกัน คนอื่นสแกนแล้วเข้าไม่ได้ */
function isLocal(url: string): boolean {
  try {
    return /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|\[::1\])|\.local$/.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

/** ที่อยู่เว็บที่คนอื่นเปิดได้จริง หรือ null ถ้ายังไม่ได้ขึ้นออนไลน์ */
export function publicSiteUrl(): string | null {
  const own = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (own && !isLocal(own)) return new URL(own).origin;
  // Vercel ตั้งค่านี้ให้เอง เป็นโดเมนหลักของโปรเจกต์ (ไม่ใช่ลิงก์ชั่วคราวของแต่ละ deploy)
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : null;
}
