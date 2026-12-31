// ภาพคิวอาร์โค้ด (SVG คมทุกขนาด) สีเข้มบนพื้นขาวเสมอไม่ว่าธีมไหน
import { QR_DARK, QR_LIGHT, qrPath } from "@/lib/qr";

export default function QrImage({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  const { size, path } = qrPath(value);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={`rounded-lg ${className}`}>
      <rect width={size} height={size} fill={QR_LIGHT} />
      <path d={path} fill={QR_DARK} />
    </svg>
  );
}
