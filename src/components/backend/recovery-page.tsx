import Link from "next/link";
import { cookies } from "next/headers";
import { requestRecovery, resetPassword } from "@/app/recovery-actions";
import { PublicHeader } from "@/components/public/header";
import styles from "@/components/public/public.module.css";
import { translator } from "@/lib/locale";
import {
  readRecoveryCookie,
  recoveryCookie,
  recoveryOrigin,
} from "@/lib/recovery";
import { Notice } from "./shell";
import { Submit } from "./submit";

export async function RecoveryPage({
  reset = false,
  params,
}: {
  reset?: boolean;
  params: { error?: string; message?: string };
}) {
  const { t } = await translator();
  let error = params.error;
  let configured = true;
  try {
    recoveryOrigin(process.env);
  } catch {
    configured = false;
    error = "unavailable";
  }
  const hasLink =
    reset &&
    Boolean(
      readRecoveryCookie((await cookies()).get(recoveryCookie.name)?.value),
    );
  if (reset && !hasLink && !error) error = "link";
  const validationError =
    error === "link"
      ? t(
          "Сілтеме жарамсыз, ескірген немесе бұрын қолданылған.",
          "Ссылка недействительна, истекла или уже использована.",
        )
      : error === "password"
        ? t(
            "8–128 таңбадан тұратын басқа құпиясөз таңдаңыз.",
            "Выберите другой пароль длиной от 8 до 128 символов.",
          )
        : error === "mismatch"
          ? t("Құпиясөздер сәйкес келмейді.", "Пароли не совпадают.")
          : undefined;
  return (
    <>
      <PublicHeader />
      <main className={styles.auth}>
        <section className="form-panel">
          <h1>
            {reset
              ? t("Жаңа құпиясөз", "Новый пароль")
              : t("Құпиясөзді қалпына келтіру", "Восстановление пароля")}
          </h1>
          {validationError ? (
            <p role="alert">{validationError}</p>
          ) : (
            <Notice error={error} />
          )}
          {!reset && params.message === "requested" && !error && (
            <p role="status">
              {t(
                "Бұл email аккаунтқа тіркелген болса, құпиясөзді қалпына келтіру сілтемесі жіберіледі.",
                "Если с этим email связан аккаунт, мы отправим ссылку для сброса пароля.",
              )}
            </p>
          )}
          {(!reset || (hasLink && error !== "link")) && (
            <form action={reset ? resetPassword : requestRecovery}>
              {reset ? (
                <>
                  <label>
                    {t("Жаңа құпиясөз", "Новый пароль")}
                    <input
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      aria-describedby="reset-password-hint"
                      required
                    />
                  </label>
                  <label>
                    {t("Құпиясөзді растау", "Подтвердите пароль")}
                    <input
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                  </label>
                  <p className="field-hint" id="reset-password-hint">
                    {t(
                      "Құпиясөз: 8–128 таңба.",
                      "Пароль: от 8 до 128 символов.",
                    )}
                  </p>
                </>
              ) : (
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                  />
                </label>
              )}
              <Submit
                disabled={!configured}
                pendingLabel={
                  reset
                    ? t("Сақталып жатыр…", "Сохраняем…")
                    : t("Жіберіліп жатыр…", "Отправляем…")
                }
              >
                {reset
                  ? t("Құпиясөзді сақтау", "Сохранить пароль")
                  : t("Сілтемені жіберу", "Отправить ссылку")}
              </Submit>
            </form>
          )}
          <div className={styles.authLinks}>
            <Link href="/sign-in">
              {t("Кіру бетіне оралу", "Вернуться ко входу")}
            </Link>
            {reset && (
              <Link href="/forgot-password">
                {t("Жаңа сілтеме сұрау", "Запросить новую ссылку")}
              </Link>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
