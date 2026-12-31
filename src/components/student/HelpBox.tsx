// กล่องท้ายหน้า ค้นหา / FAQ: ถ้าหาคำตอบไม่เจอให้ติดต่อใคร (ใส่เบอร์และอีเมลที่ src/lib/site.ts)
import "./help-box.css";
import Icon from "@/components/ui/Icon";
import { getDict } from "@/lib/i18n/server";
import { DEPARTMENT_URL, HELP_EMAIL, HELP_PHONE } from "@/lib/site";

/** "02-555-2000 ต่อ 1234" -> "tel:025552000" (ตัดเลขต่อออก) */
const telHref = (phone: string): string => `tel:${phone.split(/[^\d\s()+-]/)[0].replace(/[^\d+]/g, "")}`;

export default async function HelpBox() {
  const { t } = await getDict();
  const h = t.helpBox;
  return (
    <section aria-labelledby="help-title" className="help-box">
      <Icon name="headset" size={44} className="help-icon" />
      <h2 id="help-title" className="text-xl">
        {h.title}
      </h2>
      <p>{h.desc}</p>
      {HELP_PHONE || HELP_EMAIL ? (
        <ul className="help-ways">
          {HELP_PHONE ? (
            <li>
              <Icon name="phone" size={20} className="help-icon" />
              {h.phone} <a href={telHref(HELP_PHONE)}>{HELP_PHONE}</a>
            </li>
          ) : null}
          {HELP_EMAIL ? (
            <li>
              <Icon name="mail" size={20} className="help-icon" />
              {h.email} <a href={`mailto:${HELP_EMAIL}`}>{HELP_EMAIL}</a>
            </li>
          ) : null}
        </ul>
      ) : null}
      <p>
        <a href={DEPARTMENT_URL} target="_blank" rel="noopener noreferrer" className="help-unit">
          {h.unit}
        </a>
      </p>
    </section>
  );
}
