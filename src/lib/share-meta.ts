import "server-only";
// ข้อมูลที่ LINE / Facebook / Messenger อ่านไปทำ "การ์ดตัวอย่าง" เวลามีคนส่งลิงก์ (Open Graph)
import type { Metadata } from "next";
import type { Lang } from "@/lib/i18n/lang";
import { publicSiteUrl } from "@/lib/site-url";

/** ภาพกลางของเว็บ 1200x630 (ใช้เมื่อหัวข้อไม่มีภาพปก) เปลี่ยนภาพได้โดยวางไฟล์ใหม่ทับ public/share-card.png */
const DEFAULT_IMAGE = { url: "/share-card.png", width: 1200, height: 630 };

export function shareMeta(opts: {
  title: string;
  description: string;
  siteName: string;
  lang: Lang;
  /** ที่อยู่หน้า เช่น /topic/icit */
  path: string;
  /** ภาพปกของหัวข้อ (URL เต็ม) */
  cover?: string | null;
}): Metadata {
  // ใช้ภาพปกเฉพาะ JPG/PNG เพราะบางแอปอ่าน WebP ในการ์ดตัวอย่างไม่ได้
  const image = opts.cover && /\.(jpe?g|png)$/i.test(opts.cover) ? { url: opts.cover } : DEFAULT_IMAGE;
  return {
    metadataBase: new URL(publicSiteUrl() ?? "http://localhost:3000"),
    title: opts.title,
    description: opts.description,
    openGraph: {
      type: "website",
      siteName: opts.siteName,
      locale: opts.lang === "en" ? "en_US" : "th_TH",
      title: opts.title,
      description: opts.description,
      url: opts.path,
      images: [{ ...image, alt: opts.title }],
    },
    twitter: { card: "summary_large_image", title: opts.title, description: opts.description, images: [image.url] },
  };
}
