# FRESHY QUEST

เว็บแอปแนะนำข้อมูลสำหรับนักศึกษาใหม่ พร้อมระบบหลังบ้านสำหรับจัดการสื่อ พัฒนาด้วย Next.js, Tailwind CSS และ Supabase

## ภาพรวมสถานะเว็บ

| ส่วน | สถานะจากโค้ดในโปรเจกต์ |
|---|---|
| หน้าเว็บนักศึกษา: หน้าแรก แผนที่ด่าน หน้าด่าน ค้นหา และ checklist | มีหน้าและองค์ประกอบหลักแล้ว |
| เข้าสู่ระบบหลังบ้านและกู้คืนรหัสผ่าน | มีหน้าและ API แล้ว; ต้องตั้งค่า Supabase และทดสอบกับบัญชีจริงก่อนสาธิต |
| CMS: สร้าง/แก้ไข/ค้นหา/กรอง/จัดการสถานะสื่อ | มีหน้าและ API สำหรับสื่อแล้ว |
| อัปโหลดสื่อและจัดเก็บไฟล์ | มีส่วนอัปโหลดและการเชื่อม Storage ในโค้ด; การใช้งานจริงขึ้นกับการตั้งค่า Supabase Storage |
| สิทธิ์ Admin/Editor | มีกฎในแอปและฐานข้อมูล (RLS); หน้าจัดการบัญชีผู้ใช้ยังไม่พบในโปรเจกต์ |
| เพลย์ลิสต์ | มีหน้า CMS สำหรับสร้างชุด เปลี่ยนชื่อ/ชุดหน้าแรก จัดลำดับ และลบชุดที่ไม่ใช่หน้าแรก; ต้องติดตั้ง SQL patch ใน Supabase |
| ข้อมูลวิดีโอจริงครบ 10 หัวข้อ | เป็นข้อมูลที่จะเติมตามความพร้อมของสื่อ; ตรวจจำนวนรายการจริงใน Supabase ก่อนนำเสนอ |

สถานะนี้เป็นการตรวจจากไฟล์ใน repository ไม่ใช่ผลทดสอบการทำงานกับ Supabase จริง

## เริ่มใช้งานในเครื่อง

ต้องติดตั้ง Node.js รุ่น LTS ก่อน จากโฟลเดอร์โปรเจกต์เปิด PowerShell แล้วรัน:

```powershell
npm install
Copy-Item .env.local.example .env.local
npm run dev
```

กำหนดค่าตัวแปร Supabase ใน `.env.local` แล้วเปิด:

- เว็บนักศึกษา: <http://localhost:3000>
- เข้าสู่ระบบหลังบ้าน: <http://localhost:3000/admin/login>

อย่าแชร์หรือ commit `.env.local` เพราะไฟล์นี้มีค่าการเชื่อมต่อส่วนตัว

## ตั้งค่า Supabase

1. สร้างโปรเจกต์ Supabase และใส่ `NEXT_PUBLIC_SUPABASE_URL` กับ `NEXT_PUBLIC_SUPABASE_ANON_KEY` ใน `.env.local`
2. รัน `supabase/schema.sql` ใน SQL Editor (มีโครงสร้าง Playlist CMS รวมอยู่ด้วย)
3. สร้างผู้ใช้ใน Authentication แล้วผูกบัญชีกับ `public.profiles` และบทบาทใน `public.roles` ตามตัวอย่างใน `supabase/create_first_users.sql`
4. ตรวจการตั้งค่า Storage bucket และนโยบายสิทธิ์ตาม `supabase/schema.sql`
5. รีสตาร์ตเซิร์ฟเวอร์พัฒนาเมื่อแก้ `.env.local`

ห้ามเปิดเผย `SUPABASE_SERVICE_ROLE_KEY` หรือใช้ชื่อนี้โดยเติม `NEXT_PUBLIC_` นำหน้า

## เส้นทางหลัก

### เว็บนักศึกษา

- `/` หน้าแรกและ Quest Map
- `/quests` รายการด่านและตัวกรอง
- `/quest/[slug]` หน้ารายละเอียด/รับชมด่าน
- `/search` ค้นหาข้อมูล
- `/checklist` checklist สำหรับนักศึกษา

### ระบบหลังบ้าน

- `/admin/login` เข้าสู่ระบบ
- `/admin` แดชบอร์ด
- `/admin/media` คลังสื่อ
- `/admin/media/new` เพิ่มสื่อ
- `/admin/media/[id]` แก้ไขสื่อ
- `/admin/media/trash` รายการที่ลบและกู้คืน
- `/admin/media/[id]/preview` ดูตัวอย่างสื่อ
- `/admin/playlists` สร้างและจัดการ Playlist (Admin)

เอกสารแผนผังระบบและรายการฟังก์ชันอยู่ที่ [docs/WEB_PRESENTATION.md](docs/WEB_PRESENTATION.md)

## คำสั่งที่มี

```powershell
npm run dev
npm run build
npm run lint
```

## หมายเหตุ

- หน้าแรกและข้อมูลสื่อเรียก Supabase; หากบริการหยุดชั่วคราวหรือค่าการเชื่อมต่อไม่ถูกต้อง ข้อมูลอาจโหลดไม่สำเร็จ
- ใช้ `src/lib/permissions.ts` และนโยบาย RLS/trigger ใน `supabase/schema.sql` ควบคุมสิทธิ์ร่วมกัน
- UI ปัจจุบันมีการจัดการสื่อและ Playlist; ยังไม่พบหน้าจอจัดการบัญชีผู้ใช้
- หากใช้ Supabase ที่ตั้งค่าไว้ก่อนหน้านี้ ให้รัน `supabase/patches/playlist_admin_functions.sql` ใน SQL Editor ก่อนใช้ Playlist CMS
- สีและรูปแบบตัวอักษรหลักกำหนดใน `src/app/globals.css`
