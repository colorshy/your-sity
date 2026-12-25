import Link from "next/link";
import { reportPrivateMessage } from "@/app/privacy-actions";
import { Submit } from "@/components/backend/submit";

export function MessageReportForm({
  peerUid,
  messageId,
  locale,
}: {
  peerUid: string;
  messageId: string;
  locale: string;
}) {
  const t = (kk: string, ru: string) => (locale === "kk" ? kk : ru);
  return (
    <details className="message-report">
      <summary>{t("Шағымдану", "Пожаловаться")}</summary>
      <div className="message-report-body">
        <p className="message-report-disclosure">
          {t(
            "Модераторларға тек осы кіріс хабардың үзіндісі (500 таңбаға дейін) мен уақыты жіберіледі. Қалған хат алмасу құпия қалады.",
            "Модераторам будет передан только фрагмент этого входящего сообщения (до 500 символов) и его время. Остальная переписка остаётся приватной.",
          )}
        </p>
        <form action={reportPrivateMessage}>
          <input type="hidden" name="peer" value={peerUid} />
          <input type="hidden" name="message" value={messageId} />
          <label>
            {t("Шағым себебі", "Причина жалобы")}
            <select name="category" required defaultValue="">
              <option value="" disabled>
                {t("Себебін таңдаңыз", "Выберите причину")}
              </option>
              <option value="spam">{t("Спам", "Спам")}</option>
              <option value="harassment">
                {t("Қудалау немесе қорлау", "Домогательства или оскорбления")}
              </option>
              <option value="threats">{t("Қауіп төндіру", "Угрозы")}</option>
              <option value="scam">{t("Алаяқтық", "Мошенничество")}</option>
              <option value="other">{t("Басқа", "Другое")}</option>
            </select>
          </label>
          <label>
            {t("Сипаттама (міндетті емес)", "Описание (необязательно)")}
            <textarea name="description" maxLength={1000} rows={3} />
          </label>
          <Submit>{t("Шағым жіберу", "Отправить жалобу")}</Submit>
        </form>
        <Link className="message-report-block" href={"/people/" + peerUid}>
          {t("Профильде бұғаттауды басқару", "Управление блокировкой в профиле")}
        </Link>
      </div>
    </details>
  );
}
