// ตารางช่องทางติดต่อหน่วยงานในหน้า ค้นหา / FAQ (ข้อมูลอยู่ที่ src/lib/contacts.ts)
// จอกว้างเป็นตาราง 4 คอลัมน์ (เบอร์กลางอยู่หัวตาราง ในช่องเหลือแค่เบอร์ต่อ) · มือถือแยกทีละเรื่องและเขียนเบอร์เต็ม
import "./office-contacts.css";
import Icon from "@/components/ui/Icon";
import { MAIN_PHONE, OFFICES, phoneHref } from "@/lib/contacts";
import { getDict } from "@/lib/i18n/server";

export default async function OfficeContacts() {
  const { t, lang } = await getDict();
  const o = t.offices;
  return (
    <section aria-labelledby="contact-title" className="offices">
      <h2 id="contact-title" className="faq-group-title">
        <Icon name="phone" size={26} />
        {o.title}
      </h2>
      <table className="office-table">
        <thead>
          <tr>
            <th scope="col">{o.topic}</th>
            <th scope="col">{o.unit}</th>
            <th scope="col">
              {o.phone} {MAIN_PHONE} {o.ext}
            </th>
            <th scope="col">LINE</th>
          </tr>
        </thead>
        <tbody>
          {OFFICES.map((x) => (
            <tr key={x.topic.th}>
              <th scope="row">
                <span className="office-topic">
                  <Icon name={x.icon} size={22} />
                  {x.topic[lang]}
                </span>
              </th>
              <td>{x.unit[lang]}</td>
              <td className={x.ext ? "" : "office-none"}>
                {x.ext ? (
                  <a href={phoneHref(x.ext)}>
                    <span className="office-repeat">
                      {MAIN_PHONE} {o.ext}{" "}
                    </span>
                    {x.ext}
                  </a>
                ) : (
                  "–"
                )}
              </td>
              <td className={x.line ? "" : "office-none"}>
                {x.line ? (
                  <a href={x.line.url} target="_blank" rel="noopener noreferrer">
                    <span className="office-repeat">LINE </span>
                    {x.line.id}
                  </a>
                ) : (
                  "–"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
