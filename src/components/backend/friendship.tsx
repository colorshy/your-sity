import { changeFriendship } from "@/app/actions";
import type { FriendOperation, Friendship } from "@/lib/appwrite/types";
import { translator } from "@/lib/locale";
import { Submit } from "./submit";

export async function FriendshipControls({
  row,
  actor,
  target,
  source,
}: {
  row: Friendship | null;
  actor: string;
  target: string;
  source: "profile" | "friends";
}) {
  const { t } = await translator();
  const outgoing = row?.requester_id === actor;
  const labels = {
    remove: t("Достардан өшіру", "Удалить из друзей"),
    send: t("Дос ретінде қосу", "Добавить в друзья"),
    cancel: t("Сұраудан бас тарту", "Отменить заявку"),
    accept: t("Қабылдау", "Принять"),
    decline: t("Қабылдамау", "Отклонить"),
  };
  const operations: FriendOperation[] = !row
    ? ["send"]
    : row.status === "accepted"
      ? ["remove"]
      : outgoing
        ? ["cancel"]
        : ["accept", "decline"];
  return (
    <div className="beta-actions">
      {row && source === "profile" && (
        <p>
          {row.status === "accepted"
            ? t("Достар", "В друзьях")
            : outgoing
              ? t("Сұрау жіберілді", "Заявка отправлена")
              : t("Сұрауға жауап беру", "Ответить на заявку")}
        </p>
      )}
      {operations.map((operation) => (
        <form action={changeFriendship} key={operation}>
          <input type="hidden" name="target" value={target} />
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="operation" value={operation} />
          {row && <input type="hidden" name="request" value={row.request_id} />}
          <Submit pendingLabel={t("Сақталып жатыр…", "Сохраняем…")}>
            {labels[operation]}
          </Submit>
        </form>
      ))}
    </div>
  );
}
