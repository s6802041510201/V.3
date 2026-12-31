// เตรียมไฟล์คลิป HTML ในเบราว์เซอร์: ตรวจ ใส่ส่วนที่เว็บต้องใช้ ทำฉบับสำหรับนักศึกษา และบีบอัด
import type { Clip3DApi } from "@/lib/clip3d";

/** ส่วนที่ต้องมีครบ ไม่อย่างนั้นช่องกรอกในเว็บแก้คลิปไม่ได้ */
const NEEDED = ['id="assets"', 'id="engine"', 'class="shot"', 'id="api"', "window.clipApi"];
export const isClipHtml = (html: string): boolean => /^\s*<!doctype html/i.test(html) && NEEDED.every((part) => html.includes(part));

// Safari บน iPhone วาดข้อความไทยแบบจัดกลางผิดตำแหน่ง (โค้ดเดียวกับใน public/clip3d/icit.html ใส่ซ้ำได้ ไม่ทำงานสองรอบ)
const CENTER_FIX = `<script>for(const k of['fillText','strokeText']){const P=CanvasRenderingContext2D.prototype,f=P[k];if(f.fixed)continue;P[k]=function(s,X,Y,m){const a=this.textAlign;if(m!==undefined||(a!=='center'&&a!=='right'))return f.apply(this,arguments);const w=this.measureText(s).width;this.textAlign='left';f.call(this,s,a==='center'?X-w/2:X-w,Y);this.textAlign=a};P[k].fixed=true}</script>`;

/** ใส่ข้อความต่อท้าย <head> ตัวแรก (ใช้ฟังก์ชันแทนข้อความ เพราะเนื้อไฟล์อาจมีเครื่องหมาย $) */
const afterHead = (html: string, add: string) => html.replace(/<head[^>]*>/i, (head) => head + add);

/** คลิปที่เพิ่มใหม่: แยกที่เก็บงานแก้ของแต่ละคลิป และให้เปิดในหน้าแก้ไขได้ */
export function toSourceHtml(html: string, id: string): string {
  const own = html.replace(/<html[^>]*>/i, () => `<html lang="th" class="embed" data-v="-${id}">`);
  return afterHead(own, CENTER_FIX);
}

// ฉบับนักศึกษา: เหลือแค่จอกับปุ่มเล่น เต็มพื้นที่กรอบ
const VIEW_CSS = `<style>html,body{height:100%}body{margin:0;overflow:hidden;background:#111a30}main{max-width:none!important;padding:0!important;height:100vh;height:100dvh}main>h1,#dl,#out,#ch,#edit,#pics,#picb,#tog,#fit{display:none!important}#left{height:100%;display:flex;flex-direction:column}#stage,#stage.tall:not(:fullscreen){flex:1;min-height:0;width:100%!important;aspect-ratio:auto!important;border-radius:0!important}#bar1{padding:8px 10px!important}@media(max-width:560px){#bar1{gap:6px!important}#bar1 button{padding:0 9px;font-size:14px}#seek{flex:1 1 100px!important}#clock{min-width:0!important;font-size:14px}}</style>`;
// iPhone ไม่มีโหมดเต็มจอของเบราว์เซอร์ จึงบอกหน้าเว็บให้ขยายกรอบแทน (ดู ClipStage)
const VIEW_FULL = `<script>(()=>{const f=document.getElementById('fs');if(!f||document.getElementById('stage').requestFullscreen)return;let on=false;f.hidden=false;f.onclick=()=>{on=!on;f.textContent=on?'ออกจากเต็มจอ':'เต็มจอ';parent.postMessage({clip:'full',on},'*')}})()</script>`;

/** ทำฉบับสำหรับนักศึกษา: ตัดตัวสร้าง MP4 ออก (หนักและไม่ได้ใช้) แล้วซ่อนเครื่องมือแก้ */
export function toViewerHtml(html: string): string {
  const light = html.replace(/(<script id="mb"[^>]*>)[\s\S]*?(<\/script>)/, (_, open: string, close: string) => open + close);
  const end = light.lastIndexOf("</body>");
  const body = end < 0 ? light + VIEW_FULL : light.slice(0, end) + VIEW_FULL + light.slice(end);
  const css = body.indexOf("</head>");
  return afterHead(body.slice(0, css) + VIEW_CSS + body.slice(css), CENTER_FIX);
}

export const gzip = async (data: Blob | string): Promise<Blob> => {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Blob([await new Response(stream).arrayBuffer()], { type: "application/gzip" });
};
// อ่านเข้าหน่วยความจำก่อน (arrayBuffer) อย่าใช้ .blob() ตรง ๆ เพราะ Chrome จะเขียนลงดิสก์ เครื่องที่ดิสก์ใกล้เต็มจะเปิดคลิปไม่ได้
export const gunzip = async (data: Blob): Promise<Blob> => new Blob([await new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()]);
/** ที่อยู่ชั่วคราวสำหรับเปิดคลิปในกรอบ (เลิกใช้แล้วต้อง URL.revokeObjectURL) */
export const clipUrl = (html: Blob | string): string => URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));

/** ลองเปิดคลิปในกรอบที่มองไม่เห็น เพื่อให้แน่ใจว่าเล่นและแก้ได้จริงก่อนเก็บ */
export function tryClip<T>(html: string, make: (api: Clip3DApi, page: Document) => Promise<T>): Promise<T | null> {
  const url = clipUrl(html);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:640px;height:400px;border:0";
  frame.src = url;
  document.body.append(frame);
  const deadline = Date.now() + 90_000;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return (async () => {
    try {
      while (Date.now() < deadline) {
        const api = (frame.contentWindow as (Window & { clipApi?: Clip3DApi }) | null)?.clipApi;
        if (api) {
          await Promise.race([api.ready, wait(60_000).then(() => Promise.reject(new Error("timeout")))]);
          return api.scenes().length && frame.contentDocument ? await make(api, frame.contentDocument) : null;
        }
        await wait(200);
      }
      return null;
    } catch {
      return null;
    } finally {
      frame.remove();
      URL.revokeObjectURL(url);
    }
  })();
}

/** ใช้แทน crypto.randomUUID ซึ่งไม่มีเมื่อเปิดเว็บผ่าน http ในวง Wi-Fi */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
export const newVersion = (): string => Date.now().toString(36) + newId().slice(0, 4);

/** ภาพปกจากฉากแรก ๆ ที่ไม่ได้ซ่อน */
async function makeCover(api: Clip3DApi, page: Document): Promise<Blob | null> {
  const canvas = page.getElementById("c") as HTMLCanvasElement | null;
  const scene = api.scenes().find((s) => !s.hidden && s.n >= 2) ?? api.scenes().find((s) => !s.hidden);
  if (!canvas || !scene) return null;
  page.getElementById("vw")?.click(); // ภาพปกเป็นแนวนอนเสมอ
  api.show(scene.n);
  const small = document.createElement("canvas");
  small.width = 960;
  small.height = 540;
  small.getContext("2d")?.drawImage(canvas, 0, 0, 960, 540);
  return new Promise((done) => small.toBlob(done, "image/jpeg", 0.82));
}

export type ClipFiles = { html: Blob; project: Blob; cover: Blob | null; scenes: number; seconds: number };

/** ไฟล์ทั้งชุดของการบันทึกหนึ่งครั้ง: ฉบับนักศึกษา งานแก้ และภาพปก */
export async function clipFiles(api: Clip3DApi, page: Document): Promise<ClipFiles> {
  api.pause();
  const cover = await makeCover(api, page).catch(() => null);
  return {
    html: await gzip(toViewerHtml(await api.html().text())),
    project: await gzip(api.saveProject()),
    cover,
    scenes: api.scenes().filter((s) => !s.hidden).length,
    seconds: Math.round(api.total()),
  };
}
