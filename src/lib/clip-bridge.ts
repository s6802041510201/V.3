// ตัวเชื่อมคลิป .html กับแถบปุ่มของเว็บ: ซ่อนแถบปุ่มเดิมในคลิป แล้วคุยกับหน้าเว็บผ่าน postMessage
// ใส่ตอนเปิดดูเท่านั้น ไฟล์คลิปที่เก็บไว้ไม่เปลี่ยน คลิปที่เผยแพร่ไปแล้วจึงได้ปุ่มแบบเดียวกันโดยไม่ต้องอัปใหม่
import type { Chapter } from "@/lib/quest-types";

export type ClipState = { playing: boolean; time: number; total: number; tall: boolean; subs: boolean; sound: boolean };
export type ClipMessage =
  | { clip: "ready"; canTall: boolean; chapters: Chapter[] }
  | ({ clip: "state" } & ClipState)
  | { clip: "tap" } // เบราว์เซอร์ไม่ยอมให้เริ่มเสียงจากปุ่มนอกกรอบ (iPhone) ต้องแตะที่จอคลิปก่อนหนึ่งครั้ง
  | { clip: "full"; on: boolean };
export type ClipCommand = { cmd: "toggle" | "play" } | { cmd: "seek"; time: number } | { cmd: "subs" | "sound" | "tall"; on: boolean };

const BRIDGE = `<style>#bar1{display:none!important}#big{width:84px!important;height:84px!important;background:rgb(255 255 255/.94)!important;color:#1f2b5c!important;box-shadow:0 6px 24px rgb(0 0 0/.35)}#load{color:#fff}</style>
<script>(()=>{
const $=i=>document.getElementById(i),send=m=>parent.postMessage(m,'*'),isOn=i=>$(i).getAttribute('aria-pressed')!=='false';
const playing=()=>$('play').textContent==='หยุด',time=()=>+$('seek').value;
let open=false,wait=0;
const state=()=>{wait=0;if(open)send({clip:'state',playing:playing(),time:time(),total:+$('seek').max,tall:$('vt').getAttribute('aria-pressed')==='true',subs:isOn('cc'),sound:isOn('mute')})};
new MutationObserver(()=>{wait||=setTimeout(state,30)}).observe($('bar1'),{subtree:true,childList:true,characterData:true,attributes:true});
const start=()=>{if(playing())return;$('play').click();let n=0;const at=time(),t=setInterval(()=>{n++;if(playing()&&time()-at>.4)return clearInterval(t);if(playing()&&typeof AC!=='undefined'&&AC&&AC.state!=='running'&&n>4){clearInterval(t);$('play').click();$('big').hidden=false;send({clip:'tap'})}if(n>60)clearInterval(t)},200)};
const flip=(i,on)=>{if(isOn(i)!==on)$(i).click()};
addEventListener('message',e=>{if(e.source!==parent||!e.data||!open)return;const d=e.data;
if(d.cmd==='toggle')playing()?$('play').click():start();
if(d.cmd==='play')start();
if(d.cmd==='seek'){const s=$('seek');s.value=d.time;s.dispatchEvent(new Event('input',{bubbles:true}))}
if(d.cmd==='subs')flip('cc',d.on);if(d.cmd==='sound')flip('mute',d.on);
if(d.cmd==='tall')$(d.on?'vt':'vw').click()});
clipApi.ready.then(()=>{const secs=b=>typeof START!=='undefined'&&START[b.dataset.n]>=0?START[b.dataset.n]:b.lastElementChild.textContent.split(':').reduce((a,v)=>a*60+ +v,0);
open=true;send({clip:'ready',canTall:getComputedStyle($('vt').parentElement).display!=='none',chapters:[...document.querySelectorAll('#ch button')].map(b=>({time_sec:secs(b),title:b.firstChild.textContent}))});state()});
})()</script>`;

export function withBridge(html: string): string {
  const end = html.lastIndexOf("</body>");
  return end < 0 ? html + BRIDGE : html.slice(0, end) + BRIDGE + html.slice(end);
}
