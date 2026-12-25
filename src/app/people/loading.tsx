import { translator } from "@/lib/locale";
export default async function Loading() {
  const { t } = await translator();
  return (
    <main className="empty" role="status">
      {t("Тұрғындар жүктелуде…", "Загружаем жителей…")}
    </main>
  );
}
