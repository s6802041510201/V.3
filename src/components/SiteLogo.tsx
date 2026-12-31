// โลโก้มหาวิทยาลัยหน้าชื่อเว็บ (ไฟล์ public/logo-kmutnb.png เปลี่ยนโลโก้ได้โดยวางไฟล์ใหม่ทับ)
// ขนาดเป็น px เพื่อไม่ให้โลโก้โตตามตัวอักษรขยายจนปุ่มในหัวเว็บล้นจอมือถือ
// รองพื้นขาวเสมอ เพราะโลโก้มีสีเทาและตัวอักษรดำ จะอ่านไม่ออกบนพื้นเข้ม
export default function SiteLogo() {
  return (
    <span className="flex h-[36px] shrink-0 items-center rounded-md bg-white px-[4px] sm:h-[44px] sm:px-[6px]">
      {/* eslint-disable-next-line @next/next/no-img-element -- ภาพเล็กในเว็บเอง ไม่ต้องผ่าน next/image */}
      <img src="/logo-kmutnb.png" alt="KMUTNB" width={400} height={95} className="h-[24px] w-auto sm:h-[32px]" />
    </span>
  );
}
