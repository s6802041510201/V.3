// หัวข้อทั้งหมด: ค้นหา + ตัวกรองหมวดหมู่ + การ์ดทุกหัวข้อที่เผยแพร่อยู่
import type { Metadata } from "next";
import TopicBrowser from "@/components/student/TopicBrowser";
import { getDict } from "@/lib/i18n/server";
import { getAllSummaries } from "@/lib/public-data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).t.meta.quests };
}

export default async function TopicsPage() {
  return <TopicBrowser quests={await getAllSummaries()} />;
}
