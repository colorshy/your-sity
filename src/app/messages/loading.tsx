import { translator } from "@/lib/locale";
export default async function Loading() {
  const { t } = await translator();
  return (
    <main className="form-panel" role="status">
      {t("Чат жүктелуде…", "Загружаем переписку…")}
    </main>
  );
}
