-- =====================================================================
-- ใส่รายการบทให้คลิป 2 เรื่องที่ในไฟล์คลิปไม่มีชื่อบท: ห้องสมุด และ การลงทะเบียน
-- วิธีใช้: Supabase -> SQL Editor -> วางทั้งไฟล์ -> Run (รันซ้ำได้ ถ้ามีบทอยู่แล้วจะไม่เขียนทับ)
-- แก้ชื่อหรือเวลาภายหลังได้ในหน้าแก้ไขหัวข้อ ส่วน "บท (Chapters)"
-- =====================================================================

update public.media set chapters = '[
  {"time_sec": 0, "title": "เปิดเรื่อง"},
  {"time_sec": 9, "title": "ที่ตั้งและเวลาเปิด"},
  {"time_sec": 37, "title": "การเข้าใช้และทรัพยากร"},
  {"time_sec": 53, "title": "ค้นหาหนังสือด้วย OPAC"},
  {"time_sec": 81, "title": "ยืมหนังสือ"},
  {"time_sec": 104, "title": "ยืมต่อและจองหนังสือ"},
  {"time_sec": 111, "title": "คืนช้าและค่าปรับ"},
  {"time_sec": 133, "title": "ฐานข้อมูลออนไลน์"},
  {"time_sec": 156, "title": "พื้นที่อ่านและห้องติว"},
  {"time_sec": 176, "title": "ข้อปฏิบัติในห้องสมุด"},
  {"time_sec": 195, "title": "สรุปและช่องทางติดต่อ"}
]'::jsonb
where slug = 'library' and coalesce(jsonb_array_length(chapters), 0) = 0;

update public.media set chapters = '[
  {"time_sec": 0, "title": "เปิดเรื่อง"},
  {"time_sec": 21, "title": "เช็กวันลงทะเบียน"},
  {"time_sec": 46, "title": "เข้าสู่ระบบ"},
  {"time_sec": 62, "title": "เปิดเมนูลงทะเบียน"},
  {"time_sec": 80, "title": "เลือกรายวิชา"},
  {"time_sec": 107, "title": "ตรวจสอบและยืนยัน"},
  {"time_sec": 121, "title": "ชำระเงิน"},
  {"time_sec": 147, "title": "ดูผลลงทะเบียนและตารางเรียน"},
  {"time_sec": 162, "title": "ลงล่าช้า เพิ่ม หรือถอนวิชา"},
  {"time_sec": 179, "title": "ดูผลการเรียน"},
  {"time_sec": 198, "title": "คำนวณเกรดล่วงหน้า"},
  {"time_sec": 212, "title": "ดูผ่านแอปมือถือ"},
  {"time_sec": 226, "title": "สรุปและช่องทางติดต่อ"}
]'::jsonb
where slug = 'registration' and coalesce(jsonb_array_length(chapters), 0) = 0;

-- ผลที่ควรเห็น: library 11 บท, registration 13 บท
select slug, title, jsonb_array_length(chapters) as chapters from public.media where slug in ('library', 'registration') order by slug;
