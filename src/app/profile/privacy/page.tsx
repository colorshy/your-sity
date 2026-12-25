import Link from "next/link";
import {
  unblockResident,
  unmuteResident,
  updatePrivacyPreferences,
} from "@/app/privacy-actions";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { Configuration, Notice, Shell } from "@/components/backend/shell";
import { Submit } from "@/components/backend/submit";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  const [{ t }, params, prefs, lists] = await Promise.all([
    translator(),
    searchParams,
    service.preferences(),
    service.blockedAndMutedUsers(),
  ]);

  return (
    <Shell>
      <Link className="privacy-back" href="/profile">
        ← {t("Профильге оралу", "Назад в профиль")}
      </Link>
      <h1>
        {t(
          "Құпиялылық және қауіпсіздік баптаулары",
          "Настройки приватности и безопасности",
        )}
      </h1>
      <Notice error={params.error} message={params.message} />

      {service.repo.supportsPreferences ? (
        <form action={updatePrivacyPreferences} className="form-panel privacy-form">
          <fieldset className="privacy-fieldset">
            <legend>
              {t(
                "Сізге жеке хабарды кім жаза алады",
                "Кто может писать вам личные сообщения",
              )}
            </legend>
            <label className="privacy-option">
              <input
                type="radio"
                name="dm_policy"
                value="everyone"
                defaultChecked={prefs.dm_policy === "everyone"}
              />
              <span>
                <strong>{t("Барлық қала тұрғындары", "Все жители города")}</strong>
                <small>
                  {t(
                    "Кез келген бұғатталмаған тұрғын сізбен чат бастай алады.",
                    "Любой незаблокированный житель может начать с вами диалог.",
                  )}
                </small>
              </span>
            </label>
            <label className="privacy-option">
              <input
                type="radio"
                name="dm_policy"
                value="friends"
                defaultChecked={prefs.dm_policy === "friends"}
              />
              <span>
                <strong>{t("Тек достар", "Только друзья")}</strong>
                <small>
                  {t(
                    "Жаңа хабарларды тек расталған достарыңыз жібере алады.",
                    "Отправлять новые сообщения смогут только подтверждённые друзья.",
                  )}
                </small>
              </span>
            </label>
            <label className="privacy-option">
              <input
                type="radio"
                name="dm_policy"
                value="nobody"
                defaultChecked={prefs.dm_policy === "nobody"}
              />
              <span>
                <strong>{t("Ешкім", "Никто")}</strong>
                <small>
                  {t(
                    "Барлық жаңа кіріс хабарлар өшіріледі.",
                    "Отправка любых новых входящих сообщений будет ограничена.",
                  )}
                </small>
              </span>
            </label>
            <p className="privacy-note">
              {t(
                "Бұрынғы хат алмасу тарихы сақталады — баптау тек жаңа хабарлар жіберуге әсер етеді.",
                "История существующих переписок сохраняется — настройка влияет только на отправку новых сообщений.",
              )}
            </p>
          </fieldset>

          <fieldset className="privacy-fieldset">
            <legend>{t("Оқу күйлері", "Статусы прочтения")}</legend>
            <label className="privacy-option">
              <input
                type="checkbox"
                name="read_receipts"
                defaultChecked={prefs.read_receipts}
              />
              <span>
                <strong>
                  {t(
                    "Оқылғаны туралы белгілерді көрсету",
                    "Показывать отметки о прочтении",
                  )}
                </strong>
                <small>
                  {t(
                    "Бұл өзара баптау: өшірсеңіз, сіз де, әңгімелесушіңіз де оқу күйін көрмейді. Оқылмаған хабар белгісі өз тізіміңізде бұрынғыдай тазартылады.",
                    "Это взаимная настройка: если отключить её, ни вы, ни собеседник не увидите статусы прочтения. Локальный индикатор непрочитанных диалогов продолжит очищаться.",
                  )}
                </small>
              </span>
            </label>
          </fieldset>

          <Submit>{t("Баптауларды сақтау", "Сохранить настройки")}</Submit>
        </form>
      ) : (
        <section className="form-panel privacy-form" role="status">
          <p>
            {t(
              "Құпиялылық баптауларын сақтау бұл ортада қолжетімсіз.",
              "Хранилище настроек приватности недоступно в этой среде.",
            )}
          </p>
        </section>
      )}

      <section className="form-panel privacy-section">
        <h2>
          {t("Бұғатталған пайдаланушылар", "Заблокированные пользователи")} (
          {lists.blocked.length})
        </h2>
        {lists.blocked.length ? (
          <ul className="blocked-list">
            {lists.blocked.map((person) => (
              <li key={person.uid} className="blocked-row">
                <span className="blocked-name">{person.name}</span>
                <form action={unblockResident}>
                  <input type="hidden" name="target" value={person.uid} />
                  <Submit>{t("Бұғаттан шығару", "Разблокировать")}</Submit>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            {t(
              "Бұғатталған пайдаланушылар жоқ.",
              "Заблокированных пользователей нет.",
            )}
          </p>
        )}
      </section>

      <section className="form-panel privacy-section">
        <h2>
          {t("Дыбысы өшірілген пайдаланушылар", "Заглушённые пользователи")} (
          {lists.muted.length})
        </h2>
        {lists.muted.length ? (
          <ul className="blocked-list">
            {lists.muted.map((person) => (
              <li key={person.uid} className="blocked-row">
                <span className="blocked-name">{person.name}</span>
                <form action={unmuteResident}>
                  <input type="hidden" name="target" value={person.uid} />
                  <Submit>
                    {t("Дыбысты қосу", "Отменить заглушение")}
                  </Submit>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            {t(
              "Дыбысы өшірілген пайдаланушылар жоқ.",
              "Заглушённых пользователей нет.",
            )}
          </p>
        )}
      </section>
    </Shell>
  );
}
