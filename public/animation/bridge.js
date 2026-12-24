/* สะพานเชื่อมหน้าแอนิเมชัน ICIT EP.01 (ที่ฝังใน iframe แบบ sandbox) กับหน้า Admin ของ FRESHY QUEST
 *
 * หลักการ
 *  - ทำงานเฉพาะตอนถูกฝังใน iframe (เปิดหน้านี้เดี่ยว ๆ จะไม่ทำอะไร และหน้าเดิมทำงานได้ครบเหมือนเดิม)
 *  - iframe อยู่ใน sandbox ไม่มี allow-same-origin จึงเข้าถึงคุกกี้/เซสชัน Supabase ของเว็บไม่ได้
 *    ทุกอย่างที่ต้องใช้สิทธิ์ (บันทึกลงฐานข้อมูล อัปโหลดไฟล์) ทำที่หน้า Admin ด้านนอกเท่านั้น
 *  - รับคำสั่งเฉพาะจาก window.parent ตามรายการด้านล่าง ไม่รันโค้ดอื่นนอกจากโค้ดช็อตที่หน้าเดิมรองรับอยู่แล้ว
 *
 * ข้อความจากหน้า Admin -> iframe  (ทุกข้อความมี fq: 1)
 *   { type: "load",  id, code }          ใส่โค้ดช็อตที่แก้ไว้ (เช่น { "3": "shot(3, {...})" })
 *   { type: "hello" }                    ถามว่าพร้อมหรือยัง (ถ้าพร้อมจะตอบ ready ซ้ำ กันกรณีหน้านอกฟังช้ากว่าหน้านี้โหลดเสร็จ)
 *   { type: "info",  id }                ขอความยาวรวม ขนาดภาพ และจำนวนช็อต
 *   { type: "pause", id }                หยุดเล่น (ก่อนส่งออก)
 *   { type: "begin", id, w, h }          เริ่มส่งออก: ล็อกหน้า ปรับผืนวาดเป็น w x h คืนรายการช็อตและสิ่งที่มีผลต่อภาพของแต่ละช็อต
 *   { type: "frame", id, t }             วาดเฟรมที่เวลา t วินาที แล้วส่งภาพกลับมาเป็น ImageBitmap
 *   { type: "end",   id }                จบส่งออก: ปลดล็อกและคืนขนาดผืนวาดเดิม
 *   { type: "pcm",   id }                เรนเดอร์เสียงทั้งคลิป ส่งกลับเป็น PCM 16 บิต สเตอริโอ แทรกสลับช่อง
 * ข้อความจาก iframe -> หน้า Admin
 *   { type: "ready" }                    หน้าแอนิเมชันโหลดเสร็จแล้ว
 *   { type: "code", code }               โค้ดที่ต่างจากต้นฉบับ (ส่งใหม่ทุกครั้งที่มีการแก้)
 *   { type: "size", height }             ความสูงของเนื้อหาทั้งหน้า (px) เพื่อให้หน้านอกปรับกรอบ iframe ให้เห็นครบโดยไม่ต้องเลื่อนในกรอบ
 *   { type: "result", id, ... }          ผลของคำสั่งที่มี id
 *   { type: "error",  id, message }      คำสั่งนั้นทำไม่สำเร็จ
 */
(function () {
  "use strict";
  if (window.parent === window) return;

  var PARENT = window.parent;
  var VERSION = 1;
  // รับเลขช็อตได้ถึง 999 (คลิปแต่ละคลิปมีจำนวนช็อตไม่เท่ากัน) แล้วกรองซ้ำด้วย k in ORIG ว่ามีช็อตนั้นจริง
  var VALID_KEY = /^(0|[1-9][0-9]{0,2})$/;

  function send(msg, transfer) {
    msg.fq = VERSION;
    try {
      // ไม่รู้ origin ของหน้านอก (iframe sandbox มี origin ว่าง) ข้อมูลที่ส่งเป็นแอนิเมชันสาธารณะ ไม่มีความลับ
      PARENT.postMessage(msg, "*", transfer || []);
    } catch {
      /* หน้านอกปิดไปแล้ว */
    }
  }

  // ซ่อนแถบ "บันทึกเป็นวิดีโอ" แบบอัดสดของหน้าเดิม: ฝั่ง Admin มีปุ่มส่งออกที่คุมขนาดไฟล์ไม่เกิน 50 MB ให้แล้ว
  var style = document.createElement("style");
  style.textContent = "#recbar{display:none!important}";
  document.head.appendChild(style);

  function changedCode() {
    var d = {};
    for (var k in CODE) if (CODE[k] !== ORIG[k]) d[k] = CODE[k];
    return d;
  }

  function applyCode(code) {
    var errors = [];
    var keys = Object.keys(code || {}).filter(function (k) {
      return VALID_KEY.test(k) && typeof code[k] === "string" && k in ORIG;
    });
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var err = runCode(+k, code[k]); // รันตรวจก่อน ถ้าผิดจะคืนโค้ดเดิม และคืนข้อความผิดพลาด
      if (err) errors.push({ shot: +k, message: err.m, line: err.line || null });
      else CODE[k] = code[k];
    }
    store();
    marks();
    chapters();
    open_(ed, false); // รีเฟรชช่องโค้ดของช็อตที่เปิดอยู่ให้ตรงกับโค้ดที่โหลด
    try {
      draw(pos);
    } catch {
      /* ข้ามไป: แสดงข้อผิดพลาดที่หน้าเดิมอยู่แล้ว */
    }
    hud();
    return { applied: keys.length - errors.length, errors: errors };
  }

  // ---------- ความเร็ว ----------
  // 1) ฉาก 3D: หน้าเดิมวาดที่ 1920x1080 แล้วคัดลอกทั้งผืนทุกชั้น ทั้งที่วิดีโอที่ได้เป็น 1280x720 จึงวาดที่ 1280x720 ตั้งแต่แรก
  // 2) ตรวจโค้ดช็อต (runCode): ต้องการรู้แค่ว่าโค้ดผิดไหม จึงข้ามการวาดฉาก 3D ในขั้นตรวจ
  // 3) ตอนส่งออก: ย่อผืนวาดหลักเป็นขนาดวิดีโอ ไม่ต้องวาดใหญ่แล้วย่อทีหลัง
  var BASE_W = window.__film.cv.width;
  var BASE_H = window.__film.cv.height;
  var checking = false;
  var exporting = false;
  // ชื่อการ์ดจอที่เบราว์เซอร์ใช้วาด 3D ถ้าเป็นชื่อเหล่านี้แปลว่าวาดด้วยซีพียู (ช้ากว่าหลายเท่า)
  var SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i;
  var gpu = "";
  var K = 1; // อัตราย่อของผืนวาดหลัก (1 = ปกติ)

  try {
    if (typeof pass === "function" && typeof R3 !== "undefined" && typeof glc !== "undefined") {
      var gl = R3.getContext();
      var dbg = gl.getExtension("WEBGL_debug_renderer_info");
      gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
      var slow = SOFTWARE_GPU.test(gpu);
      var PW = 0;
      var PH = 0;
      var size3d = function (w, h) {
        if (PW === w) return;
        PW = w;
        PH = h;
        R3.setSize(w, h, false);
      };
      window.pass = function (layer) {
        if (checking) return;
        // เครื่องที่ไม่มีการ์ดจอช่วย: ตอนกดเล่นดูตัวอย่างลดความละเอียดฉากลงครึ่งหนึ่งให้ลื่นขึ้น (ไม่มีผลกับไฟล์ที่ส่งออก)
        if (slow && on && !exporting) size3d(640, 360);
        else size3d(1280, 720);
        CAM.layers.set(layer);
        R3.setViewport(0, 0, PW, PH);
        R3.setScissor(0, 0, PW, PH);
        R3.setScissorTest(true);
        R3.setClearColor(0x000000, 0);
        R3.clear();
        R3.render(SC, CAM);
        x.drawImage(glc, 0, 0, PW, PH, 0, 0, BASE_W, BASE_H);
      };
      if (slow) {
        // หยุดเล่นแล้ววาดภาพที่ค้างอยู่ใหม่ให้คมชัด
        var pauseFull = window.pause;
        window.pause = function () {
          var was = on;
          pauseFull();
          if (was && !exporting) draw(pos);
        };
      }
      var runCodeFull = window.runCode;
      window.runCode = function (n, code) {
        checking = true;
        try {
          return runCodeFull(n, code);
        } finally {
          checking = false;
        }
      };
    }
  } catch {
    /* แม่แบบรุ่นอื่น: วาดแบบเดิม */
  }

  // เงาในผืนวาดไม่ย่อตาม transform จึงต้องย่อค่าเงาเองให้ภาพเหมือนวาดใหญ่แล้วย่อ
  var scaledReady = false;
  function installScale() {
    if (scaledReady) return;
    scaledReady = true;
    var ctx = window.__film.cv.getContext("2d");
    var proto = CanvasRenderingContext2D.prototype;
    ctx.setTransform = function (a, b, c, d, e, f) {
      proto.setTransform.call(ctx, a * K, b * K, c * K, d * K, e * K, f * K);
    };
    ["shadowBlur", "shadowOffsetX", "shadowOffsetY"].forEach(function (name) {
      var d = Object.getOwnPropertyDescriptor(proto, name);
      Object.defineProperty(ctx, name, {
        configurable: true,
        get: function () {
          return d.get.call(ctx) / K;
        },
        set: function (v) {
          d.set.call(ctx, v * K);
        },
      });
    });
  }
  function setOutputSize(w, h) {
    installScale();
    K = w / BASE_W;
    var cv = window.__film.cv;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }

  // รายการช็อตพร้อม "สิ่งที่มีผลต่อภาพ" ของแต่ละช็อต หน้านอกใช้เทียบว่าช็อตไหนต้องสร้างภาพใหม่
  // ความดังเสียงไม่นับ เพราะเสียงสร้างใหม่ทุกครั้งอยู่แล้ว
  function listShots() {
    var total = window.__film.total;
    try {
      var look = {};
      for (var k in CFG) if (k !== "music" && k !== "voice" && k !== "sfx") look[k] = CFG[k];
      // ช่องตั้งค่ารวมปกติมีแค่ config({...}) ถ้ามีโค้ดอื่นด้วยให้นับทั้งก้อน
      var bare = CODE[0].replace(/\/\/[^\n]*/g, "").trim();
      var common = [look, bare.split("(").length === 2 && /^config\(/.test(bare) ? "" : bare, subsOn];
      var out = [];
      for (var n = 1; SHOTS[n]; n++) {
        var end = SHOTS[n + 1] ? START[n + 1] : total;
        var prev = SHOTS[n].enter === "push" && n > 1 ? [CODE[n - 1], SHOTS[n - 1].len] : null; // เลื่อนเข้า: เห็นท้ายช็อตก่อนหน้า
        var next = SHOTS[n + 1] && SHOTS[n + 1].enter === "sweep"; // แถบสีกวาดเริ่มตั้งแต่ท้ายช็อตนี้
        var fade = end > total - 1 ? (total - START[n]).toFixed(3) : null; // วินาทีสุดท้ายของคลิปค่อย ๆ มืด
        out.push({ n: n, start: START[n], end: end, dep: JSON.stringify([common, n, CODE[n], prev, next, fade]) });
      }
      if (out.length) return out;
    } catch {
      /* แม่แบบรุ่นอื่น: นับทั้งคลิปเป็นช็อตเดียว */
    }
    return [{ n: 1, start: 0, end: total, dep: JSON.stringify([CODE, total]) }];
  }

  var isReady = false;

  var handlers = {
    hello: function () {
      if (isReady) send({ type: "ready" });
      return Promise.resolve({});
    },
    load: function (m) {
      return Promise.resolve(applyCode(m.code));
    },
    info: function () {
      var shots = Object.keys(ORIG).filter(function (k) {
        return k !== "0";
      }).length;
      return Promise.resolve({ total: window.__film.total, width: window.__film.cv.width, height: window.__film.cv.height, shots: shots, gpu: gpu, software: SOFTWARE_GPU.test(gpu) });
    },
    pause: function () {
      pause();
      return Promise.resolve({});
    },
    // เริ่มส่งออก: ล็อกหน้าไม่ให้แก้ระหว่างทำ ปรับพื้นที่วาดเป็นขนาดวิดีโอจริง แล้วคืนรายการช็อต
    begin: function (m) {
      pause();
      try {
        // ใช้โค้ดที่เพิ่งพิมพ์แต่ยังไม่ครบเวลาหน่วง ถ้าโค้ดผิดจะใช้ของเดิมเหมือนทุกครั้ง
        clearTimeout(deb);
        if (ta.value !== CODE[ed]) apply();
      } catch {
        /* แม่แบบรุ่นอื่น */
      }
      exporting = true;
      document.body.inert = true;
      setOutputSize(Math.round(+m.w), Math.round(+m.h));
      return Promise.resolve({ total: window.__film.total, shots: listShots() });
    },
    end: function () {
      exporting = false;
      document.body.inert = false;
      setOutputSize(BASE_W, BASE_H);
      try {
        draw(pos);
      } catch {
        /* หน้าเดิมแสดงข้อผิดพลาดเอง */
      }
      return Promise.resolve({});
    },
    frame: function (m) {
      var t = +m.t;
      if (!isFinite(t)) return Promise.reject(new Error("เวลาไม่ถูกต้อง"));
      window.__film.draw(t);
      return createImageBitmap(window.__film.cv).then(function (bmp) {
        return { result: { bitmap: bmp }, transfer: [bmp] };
      });
    },
    pcm: function () {
      return window.__film.renderAudio().then(function () {
        var copy = window.__pcm.buffer.slice(0); // สำเนา ไม่ส่งต้นฉบับ (หน้านี้ยังใช้ __pcm ต่อได้)
        return { result: { pcm: copy, sampleRate: 44100, channels: 2 }, transfer: [copy] };
      });
    },
  };

  window.addEventListener("message", function (e) {
    var m = e.data;
    if (e.source !== PARENT || !m || m.fq !== VERSION || typeof m.type !== "string") return;
    var h = Object.prototype.hasOwnProperty.call(handlers, m.type) ? handlers[m.type] : null;
    if (!h) return;
    var run;
    try {
      run = Promise.resolve(h(m));
    } catch (err) {
      run = Promise.reject(err);
    }
    run.then(
      function (out) {
        var plain = out && out.result ? out.result : out || {};
        var msg = { type: "result", id: m.id };
        for (var k in plain) msg[k] = plain[k];
        send(msg, out && out.transfer);
      },
      function (err) {
        send({ type: "error", id: m.id, message: (err && err.message) || String(err) });
      },
    );
  });

  // บอกหน้านอกทุกครั้งที่โค้ดที่แก้เปลี่ยนไป (ตรวจเทียบทุก 0.7 วินาที ไม่พึ่งรายละเอียดภายในของหน้าเดิม)
  var last = null;
  function watch() {
    var cur;
    try {
      cur = JSON.stringify(changedCode());
    } catch {
      return;
    }
    if (cur !== last) {
      last = cur;
      send({ type: "code", code: JSON.parse(cur) });
    }
  }

  // รายงานความสูงเนื้อหาให้หน้านอก (ส่งเมื่อเปลี่ยนเกิน 4px กันส่งถี่)
  var lastHeight = 0;
  function reportSize() {
    var h = Math.ceil(document.body.getBoundingClientRect().height);
    if (h > 0 && Math.abs(h - lastHeight) >= 4) {
      lastHeight = h;
      send({ type: "size", height: h });
    }
  }
  if (window.ResizeObserver) new ResizeObserver(reportSize).observe(document.body);
  reportSize();

  // ลดอาการกระตุกตอนพิมพ์แก้โค้ด: หน้าเดิมระบายสีตัวอักษรและวัดความสูงกล่องใหม่ทุกครั้งที่กดแป้น
  // ที่นี่รวมเป็นครั้งเดียวต่อเฟรมภาพ และเลื่อนการ "ใช้โค้ด" ไปเป็น 0.9 วินาทีหลังหยุดพิมพ์
  // ถ้าหน้าเดิมไม่มีตัวแปรเหล่านี้ (เทมเพลตต่างรุ่น) จะข้ามไปโดยไม่กระทบอะไร
  try {
    if (typeof ta !== "undefined" && typeof paint === "function" && typeof apply === "function") {
      var paintRaf = 0;
      ta.oninput = function () {
        if (!paintRaf) {
          paintRaf = requestAnimationFrame(function () {
            paintRaf = 0;
            paint();
          });
        }
        clearTimeout(deb);
        deb = setTimeout(apply, 900);
      };
    }
  } catch {
    /* ข้าม: ใช้พฤติกรรมเดิมของหน้า */
  }

  window.__film.ready.then(function () {
    isReady = true;
    send({ type: "ready" });
    watch();
    reportSize();
    setInterval(function () {
      watch();
      reportSize();
    }, 700);
  });
})();
