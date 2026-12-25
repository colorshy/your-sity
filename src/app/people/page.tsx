import Link from "next/link";
import { requireResident } from "@/lib/auth";
import { translator } from "@/lib/locale";
import { appwriteConfig } from "@/lib/appwrite/config";
import { Configuration, Shell } from "@/components/backend/shell";
import { ProfileLink } from "@/components/backend/profile-identity";
import { Pagination, pageNumber } from "@/components/backend/pagination";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string }>;
}) {
  if (!appwriteConfig()) return <Configuration />;
  const { service } = await requireResident();
  const { t } = await translator();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const page = pageNumber(params.page);
  const invalid = Array.isArray(params.q) || query.length > 80;
  let result;
  if (!invalid) {
    try {
      result = await service.residentDirectory(query, page);
    } catch {
      /* Show no partial results on a provider or visibility failure. */
    }
  }
  return (
    <Shell>
      <h1>{t("Қала тұрғындары", "Жители города")}</h1>
      <form action="/people" className="form-panel">
        <label>
          {t("Аты бойынша іздеу", "Поиск по имени")}
          <input
            name="q"
            type="search"
            defaultValue={query.slice(0, 80)}
            maxLength={80}
          />
        </label>
        <button className="primary">{t("Іздеу", "Найти")}</button>
      </form>
      {invalid ? (
        <p role="alert">
          {t("80 таңбаға дейін енгізіңіз.", "Введите до 80 символов.")}
        </p>
      ) : !result ? (
        <p role="alert">
          {t(
            "Тізімді жүктеу мүмкін болмады. Қайта көріңіз.",
            "Не удалось загрузить список жителей. Попробуйте ещё раз.",
          )}
        </p>
      ) : (
        <>
          {result.people.length ? (
            <ul className="resident-directory">
              {result.people.map((person) => (
                <li key={person.uid} className="post">
                  <ProfileLink uid={person.uid} name={person.name} />
                  <p>
                    {person.following
                      ? t("Жазылғансыз", "Вы подписаны")
                      : t("Жазылмағансыз", "Вы не подписаны")}
                  </p>
                  {service.repo.supportsFriendships && (
                    <p>
                      {person.friendship === "accepted"
                        ? t("Достар", "Друзья")
                        : person.friendship === "outgoing"
                          ? t("Өтінім жіберілді", "Заявка отправлена")
                          : person.friendship === "incoming"
                            ? t("Кіріс өтінім", "Входящая заявка")
                            : t("Достар тізімінде жоқ", "Не в друзьях")}
                    </p>
                  )}
                  {service.repo.supportsMessages &&
                    (person.canMessage ? (
                      <Link href={"/messages/" + person.uid}>
                        {t("Хабар жазу", "Написать сообщение")}
                      </Link>
                    ) : (
                      <span className="muted-label">
                        {t("Хабарлар шектелген", "Сообщения ограничены")}
                      </span>
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">
              {t("Тұрғындар табылмады.", "Жители не найдены.")}
            </p>
          )}
          <Pagination
            page={page}
            more={result.more}
            path={"/people?q=" + encodeURIComponent(query) + "&page="}
          />
        </>
      )}
    </Shell>
  );
}
