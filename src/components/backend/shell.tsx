import Link from "next/link";
import { translator } from "@/lib/locale";
import { setLocale } from "@/app/actions";
import { signOut } from "@/app/actions";
import { appwriteConfig } from "@/lib/appwrite/config";
import { requireService } from "@/lib/auth";
import { AppNav } from "./app-nav";
export async function Shell({ children }: { children: React.ReactNode }) {
  const { locale, t } = await translator();
  const context = appwriteConfig() ? await requireService() : null;
  const onboarded = context
    ? (await context.service.profile())?.onboarded
    : false;
  const communities =
    onboarded && context ? await context.service.communities() : [];
  const joined =
    onboarded && context
      ? new Set(
          (await context.service.memberships()).map((m) => m.community_id),
        )
      : new Set<string>();
  return (
    <div className="app-layout" lang={locale}>
      <aside className="app-left">
        <Link className="brand" href="/">
          your city.
        </Link>
        <AppNav
          locale={locale}
          moderator={context?.service.isModerator()}
          messages={onboarded && context?.service.repo.supportsMessages}
          events={onboarded && context?.service.repo.supportsEvents}
        />
        <Link className="app-create" href="/create">
          {t("Жазба жасау", "Создать публикацию")}
        </Link>
        <div className="app-account">
          <span>{context?.user.name}</span>
          <form action={setLocale}>
            <input
              type="hidden"
              name="locale"
              value={locale === "kk" ? "ru" : "kk"}
            />
            <button className="join">{locale === "kk" ? "РУС" : "ҚАЗ"}</button>
          </form>
          {context && (
            <form action={signOut}>
              <button>{t("Шығу", "Выйти")}</button>
            </form>
          )}
        </div>
      </aside>
      <main className="app-center">{children}</main>
      <aside className="app-right" aria-label={t("Қала туралы", "О городе")}>
        <Link className="app-search" href="/discover">
          {t("Қауымдастықтарды іздеу", "Поиск сообществ")} →
        </Link>
        <section>
          <h2>{t("Менің қауымдастықтарым", "Мои сообщества")}</h2>
          {communities
            .filter((c) => joined.has(c.id))
            .slice(0, 5)
            .map((c) => (
              <Link key={c.id} href={"/communities/" + c.id}>
                {c[locale === "kk" ? "name_kk" : "name_ru"]}
              </Link>
            ))}
          {!joined.size && <p>{t("Әзірге жоқ", "Пока нет")}</p>}
        </section>
        <section>
          <h2>{t("Қаланы ашыңыз", "Откройте город")}</h2>
          {communities
            .filter((c) => !joined.has(c.id))
            .slice(0, 4)
            .map((c) => (
              <Link key={c.id} href={"/communities/" + c.id}>
                {c[locale === "kk" ? "name_kk" : "name_ru"]}
              </Link>
            ))}
        </section>
        <p>{t("Шымкент, Қазақстан", "Шымкент, Казахстан")}</p>
      </aside>
      <div className="app-bottom">
        <AppNav
          mobile
          moderator={context?.service.isModerator()}
          locale={locale}
          messages={onboarded && context?.service.repo.supportsMessages}
          events={onboarded && context?.service.repo.supportsEvents}
        />
      </div>
    </div>
  );
}
export async function Configuration() {
  const { t } = await translator();
  return (
    <Shell>
      <section className="form-panel">
        <h1>{t("Қызмет әзірге қолжетімсіз", "Сервис пока недоступен")}</h1>
        <p>
          {t(
            "Қосылым бапталуда. Кейінірек қайталап көріңіз.",
            "Подключение настраивается. Попробуйте позже.",
          )}
        </p>
        <Link href="/demo">
          {t("Демо нұсқаны көру", "Посмотреть демоверсию")}
        </Link>
      </section>
    </Shell>
  );
}
export async function Notice({
  error,
  message,
}: {
  error?: string;
  message?: string;
}) {
  const { t } = await translator();
  return (
    <>
      {error && (
        <p role="alert">
          {error === "rate"
            ? t(
                "Тым көп сұрау. Кейінірек қайталаңыз.",
                "Слишком много запросов. Попробуйте позже.",
              )
            : error === "unavailable"
              ? t(
                  "Қызмет уақытша қолжетімсіз. Кейінірек қайталаңыз.",
                  "Сервис временно недоступен. Попробуйте позже.",
                )
              : error === "verification"
                ? t(
                    "Растау сілтемесі жарамсыз немесе ескірген. Қайта кіріп көріңіз.",
                    "Ссылка подтверждения недействительна или истекла. Попробуйте войти снова.",
                  )
                : error === "auth"
                  ? t(
                      "Жалғастыру мүмкін болмады. Деректерді тексеріңіз. Аккаунтыңыз болса, кіру бетін пайдаланыңыз.",
                      "Не удалось продолжить. Проверьте введённые данные. Если у вас уже есть аккаунт, воспользуйтесь страницей входа.",
                    )
                  : error === "invalid"
                    ? t(
                        "Енгізілген мәндерді тексеріңіз.",
                        "Проверьте введённые значения.",
                      )
                    : error === "event_full"
                      ? t("Бос орындар қалмады.", "Свободных мест больше нет.")
                      : t(
                          "Сұрау орындалмады. Деректерді тексеріп, қайталаңыз.",
                          "Запрос не выполнен. Проверьте данные и повторите.",
                        )}
        </p>
      )}
      {message === "verify" && (
        <p role="status">
          {t(
            "Растау хаты сұралды. Email поштаңызды тексеріңіз.",
            "Письмо подтверждения запрошено. Проверьте почту.",
          )}
        </p>
      )}
      {message === "verified" && (
        <p role="status">{t("Email расталды.", "Email подтверждён.")}</p>
      )}
      {message === "saved" && (
        <p role="status">
          {t(
            "Құпиялылық баптаулары сақталды.",
            "Настройки приватности сохранены.",
          )}
        </p>
      )}
      {message === "unblocked" && (
        <p role="status">
          {t(
            "Пайдаланушы бұғаттан шығарылды.",
            "Пользователь разблокирован.",
          )}
        </p>
      )}
      {message === "unmuted" && (
        <p role="status">
          {t(
            "Пайдаланушының дыбысы қосылды.",
            "Заглушение пользователя снято.",
          )}
        </p>
      )}
      {message === "reported" && (
        <p role="status">{t("Шағым жіберілді.", "Жалоба отправлена.")}</p>
      )}
      {message === "already_reported" && (
        <p role="status">
          {t(
            "Бұл хабарға шағым бұрын жіберілген.",
            "Жалоба на это сообщение уже отправлена.",
          )}
        </p>
      )}
      {message === "claimed" && (
        <p role="status">
          {t("Шағым қарауға алынды.", "Жалоба взята в работу.")}
        </p>
      )}
      {message === "resolved" && (
        <p role="status">{t("Шешім сақталды.", "Решение сохранено.")}</p>
      )}
      {message === "edited" && (
        <p role="status">{t("Хабар өзгертілді.", "Сообщение изменено.")}</p>
      )}
      {message === "deleted" && (
        <p role="status">{t("Хабар өшірілді.", "Сообщение удалено.")}</p>
      )}
      {message === "event_created" && (
        <p role="status">{t("Оқиға жасалды.", "Событие создано.")}</p>
      )}
      {message === "event_updated" && (
        <p role="status">{t("Оқиға жаңартылды.", "Событие обновлено.")}</p>
      )}
      {message === "event_cancelled" && (
        <p role="status">{t("Оқиға болдырылмады.", "Событие отменено.")}</p>
      )}
      {message === "event_joined" && (
        <p role="status">
          {t("Сіз оқиғаға қатысасыз.", "Вы записались на событие.")}
        </p>
      )}
      {message === "event_left" && (
        <p role="status">
          {t("Қатысудан бас тарттыңыз.", "Вы отменили участие.")}
        </p>
      )}
    </>
  );
}
