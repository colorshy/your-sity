"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useFormStatus } from "react-dom";
import type { EventDetail } from "@/lib/appwrite/service";
import { maxImageBytes, uploadChunkBytes } from "@/lib/appwrite/media-limits";
import {
  EVENT_CATEGORIES,
  eventCategoryLabel,
  parseAlmatyDateTimeLocal,
  toAlmatyDateTimeLocal,
} from "@/lib/events";

const ALLOWED_COVER_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_EVENT_DURATION_MS = 14 * 86400 * 1000;
const subscribeHydration = () => () => {};

function SubmitButton({
  mode,
  locale,
  uploading,
}: {
  mode: "create" | "edit";
  locale: string;
  uploading: boolean;
}) {
  const { pending } = useFormStatus();
  const t = (kk: string, ru: string) => (locale === "kk" ? kk : ru);
  const label = uploading
    ? t("Мұқаба жүктелуде…", "Загружаем обложку…")
    : pending
      ? mode === "edit"
        ? t("Сақталуда…", "Сохраняем…")
        : t("Жасалуда…", "Создаём…")
      : mode === "edit"
        ? t("Өзгерістерді сақтау", "Сохранить изменения")
        : t("Оқиға жасау", "Создать событие");
  return (
    <button
      type="submit"
      className="primary event-submit-btn"
      disabled={pending || uploading}
      aria-busy={pending || uploading}
    >
      {label}
    </button>
  );
}

export function EventForm({
  mode,
  locale,
  action,
  event,
}: {
  mode: "create" | "edit";
  locale: string;
  action: (form: FormData) => Promise<void>;
  event?: EventDetail;
}) {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const uid = useId();
  const t = (kk: string, ru: string) => (locale === "kk" ? kk : ru);

  const [description, setDescription] = useState(event?.description ?? "");
  const [startLocal, setStartLocal] = useState(() =>
    event ? toAlmatyDateTimeLocal(event.starts_at) : "",
  );
  const [endLocal, setEndLocal] = useState(() =>
    event ? toAlmatyDateTimeLocal(event.ends_at) : "",
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const previewRef = useRef<string | null>(null);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const mimeInputRef = useRef<HTMLInputElement>(null);
  const uploadedRef = useRef(false);

  useEffect(() => {
    previewRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
      }
    };
  }, []);

  const titleId = `${uid}-title`;
  const categoryId = `${uid}-category`;
  const descId = `${uid}-description`;
  const descHintId = `${uid}-description-hint`;
  const startId = `${uid}-starts-at`;
  const endId = `${uid}-ends-at`;
  const tzHintId = `${uid}-tz-hint`;
  const locationId = `${uid}-location`;
  const venueId = `${uid}-venue`;
  const capacityId = `${uid}-capacity`;
  const coverId = `${uid}-cover`;
  const coverHintId = `${uid}-cover-hint`;

  const startsIso = parseAlmatyDateTimeLocal(startLocal) ?? startLocal;
  const endsIso = parseAlmatyDateTimeLocal(endLocal) ?? endLocal;

  function resetCoverDraft() {
    uploadedRef.current = false;
    if (draftInputRef.current) draftInputRef.current.value = "";
    if (mimeInputRef.current) mimeInputRef.current.value = "";
  }

  function handleCoverSelect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (
      !ALLOWED_COVER_MIMES.has(file.type) ||
      file.size < 16 ||
      file.size > maxImageBytes
    ) {
      setError(
        t(
          "Мұқаба 5 МиБ-тан аспайтын JPG, PNG немесе WebP сурет болуы керек.",
          "Обложка должна быть изображением JPG, PNG или WebP размером не более 5 МиБ.",
        ),
      );
      return;
    }
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
    }
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setCoverFile(file);
    setPreviewUrl(url);
    setProgress(0);
    resetCoverDraft();
    setError("");
  }

  function handleCoverRemove() {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setCoverFile(null);
    setPreviewUrl(null);
    setProgress(0);
    resetCoverDraft();
    setError("");
  }

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    setError("");
    const parsedStart = parseAlmatyDateTimeLocal(startLocal);
    const parsedEnd = parseAlmatyDateTimeLocal(endLocal);
    if (!parsedStart || !parsedEnd) {
      formEvent.preventDefault();
      setError(
        t(
          "Басталу және аяқталу уақытын дұрыс көрсетіңіз.",
          "Укажите корректные дату и время начала и окончания.",
        ),
      );
      return;
    }
    const startMs = Date.parse(parsedStart);
    const endMs = Date.parse(parsedEnd);
    if (endMs <= startMs) {
      formEvent.preventDefault();
      setError(
        t(
          "Аяқталу уақыты басталу уақытынан кейін болуы керек.",
          "Время окончания должно быть позже времени начала.",
        ),
      );
      return;
    }
    if (endMs - startMs > MAX_EVENT_DURATION_MS) {
      formEvent.preventDefault();
      setError(
        t(
          "Оқиғаның ұзақтығы 14 күннен аспауы керек.",
          "Длительность события не должна превышать 14 дней.",
        ),
      );
      return;
    }
    if (endMs <= Date.now()) {
      formEvent.preventDefault();
      setError(
        t(
          "Аяқталу уақыты болашақта болуы керек.",
          "Время окончания должно быть в будущем.",
        ),
      );
      return;
    }

    if (!coverFile || uploadedRef.current) return;

    const form = formEvent.currentTarget;
    formEvent.preventDefault();
    if (uploading || !draftInputRef.current || !mimeInputRef.current) return;

    const draft = crypto.randomUUID().replaceAll("-", "");
    setUploading(true);
    setProgress(0);

    try {
      for (let start = 0; start < coverFile.size; start += uploadChunkBytes) {
        const end = Math.min(start + uploadChunkBytes, coverFile.size);
        const response = await fetch("/api/events/cover/upload", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "x-city-draft": draft,
            "x-city-mime": coverFile.type,
            "x-city-total": String(coverFile.size),
            "x-city-start": String(start),
          },
          body: coverFile.slice(start, end),
        });
        if (!response.ok) {
          if (response.status === 415) {
            setError(
              t(
                "Сурет пішімі жарамсыз немесе файл бүлінген. Басқа JPG, PNG немесе WebP таңдаңыз.",
                "Неподдерживаемый или повреждённый файл изображения. Выберите другой JPG, PNG или WebP.",
              ),
            );
          } else if (response.status === 400) {
            setError(
              t(
                "Жүктеу деректері жарамсыз. Файлды қайта таңдап көріңіз.",
                "Некорректные параметры загрузки. Попробуйте выбрать файл заново.",
              ),
            );
          } else if (response.status === 429) {
            setError(
              t(
                "Тым көп сұрау. Бір минуттан кейін қайталап көріңіз.",
                "Слишком много запросов. Повторите попытку позже.",
              ),
            );
          } else if (response.status === 403) {
            setError(
              t(
                "Қауіпсіздік тексерісі сәтсіз аяқталды. Бетті жаңартып қайталаңыз.",
                "Не удалось подтвердить источник запроса. Обновите страницу и повторите.",
              ),
            );
          } else {
            setError(
              t(
                "Мұқабаны жүктеу мүмкін болмады. Қайта көріңіз.",
                "Не удалось загрузить обложку. Попробуйте снова.",
              ),
            );
          }
          setUploading(false);
          return;
        }
        setProgress(Math.round((end / coverFile.size) * 100));
      }

      draftInputRef.current.value = draft;
      mimeInputRef.current.value = coverFile.type;
      uploadedRef.current = true;
      setUploading(false);
      form.requestSubmit();
    } catch {
      setError(
        t(
          "Желі қатесі. Мұқаба жүктелмеді, қайта көріңіз.",
          "Ошибка сети. Обложка не загружена, попробуйте снова.",
        ),
      );
      setUploading(false);
    }
  }

  return (
    <form action={action} onSubmit={handleSubmit} className="event-form">
      {mode === "edit" && event && (
        <input type="hidden" name="event" value={event.id} />
      )}
      <input type="hidden" name="starts_at" value={startsIso} />
      <input type="hidden" name="ends_at" value={endsIso} />
      <input type="hidden" name="cover_draft" ref={draftInputRef} />
      <input type="hidden" name="cover_mime" ref={mimeInputRef} />

      <div className="event-form-field">
        <label htmlFor={titleId}>
          {t("Оқиға атауы", "Название события")}
        </label>
        <input
          id={titleId}
          name="title"
          type="text"
          required
          minLength={3}
          maxLength={120}
          defaultValue={event?.title ?? ""}
          placeholder={t(
            "Мысалы: Таңғы жүгіру клубы",
            "Например: Утренний беговой клуб",
          )}
        />
      </div>

      <div className="event-form-field">
        <label htmlFor={categoryId}>{t("Санат", "Категория")}</label>
        <select
          id={categoryId}
          name="category"
          required
          defaultValue={event?.category ?? "community"}
        >
          {EVENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {eventCategoryLabel(cat, locale)}
            </option>
          ))}
        </select>
      </div>

      <div className="event-form-field">
        <label htmlFor={descId}>{t("Сипаттама", "Описание")}</label>
        <textarea
          id={descId}
          name="description"
          required
          minLength={10}
          maxLength={3000}
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-describedby={descHintId}
          placeholder={t(
            "Бағдарлама, қатысу шарттары және пайдалы мәліметтер туралы жазыңыз.",
            "Расскажите о программе, условиях участия и полезных деталях.",
          )}
        />
        <p id={descHintId} className="field-hint">
          {description.length} / 3000
        </p>
      </div>

      <div className="event-form-row">
        <div className="event-form-field">
          <label htmlFor={startId}>
            {t("Басталу уақыты", "Начало события")}
          </label>
          <input
            id={startId}
            type="datetime-local"
            required
            value={startLocal}
            onChange={(e) => setStartLocal(e.target.value)}
            aria-describedby={tzHintId}
          />
        </div>
        <div className="event-form-field">
          <label htmlFor={endId}>
            {t("Аяқталу уақыты", "Окончание события")}
          </label>
          <input
            id={endId}
            type="datetime-local"
            required
            value={endLocal}
            onChange={(e) => setEndLocal(e.target.value)}
            aria-describedby={tzHintId}
          />
        </div>
      </div>
      <p id={tzHintId} className="field-hint event-tz-hint">
        {t(
          "Барлық уақыт Алматы/Шымкент уақытымен (UTC+5) көрсетіледі.",
          "Время указывается по Алматы/Шымкенту (UTC+5).",
        )}
      </p>

      <div className="event-form-row">
        <div className="event-form-field">
          <label htmlFor={locationId}>
            {t("Мекенжай немесе аудан", "Адрес или район")}
          </label>
          <input
            id={locationId}
            name="location"
            type="text"
            required
            minLength={2}
            maxLength={160}
            defaultValue={event?.location ?? ""}
            placeholder={t("Мысалы: Түркістан көшесі, 10", "Например: ул. Туркестанская, 10")}
          />
        </div>
        <div className="event-form-field">
          <label htmlFor={venueId}>{t("Өтетін орын", "Площадка")}</label>
          <input
            id={venueId}
            name="venue"
            type="text"
            required
            minLength={2}
            maxLength={120}
            defaultValue={event?.venue ?? ""}
            placeholder={t("Мысалы: Дендропарк", "Например: Дендропарк")}
          />
        </div>
      </div>

      <div className="event-form-field">
        <label htmlFor={capacityId}>
          {t(
            "Қатысушылар саны (міндетті емес)",
            "Лимит участников (необязательно)",
          )}
        </label>
        <input
          id={capacityId}
          name="capacity"
          type="number"
          min={1}
          max={10000}
          step={1}
          defaultValue={event?.capacity ?? ""}
          placeholder={t("Шексіз болса, бос қалдырыңыз", "Оставьте пустым, если без лимита")}
        />
      </div>

      <div className="event-form-field">
        <label htmlFor={coverId}>
          {t("Мұқаба суреті (міндетті емес)", "Обложка (необязательно)")}
        </label>
        <input
          id={coverId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={!hydrated || uploading}
          aria-describedby={coverHintId}
          onChange={(e) => {
            handleCoverSelect(e.target.files);
            e.target.value = "";
          }}
        />
        <p id={coverHintId} className="field-hint">
          {t(
            "JPG, PNG немесе WebP, 5 МиБ дейін.",
            "JPG, PNG или WebP, до 5 МиБ.",
          )}
        </p>

        {previewUrl && coverFile && (
          <div className="event-cover-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={t("Мұқаба алдын ала көрінісі", "Предпросмотр обложки")}
            />
            <button
              type="button"
              className="join event-cover-remove"
              onClick={handleCoverRemove}
              disabled={uploading}
            >
              {t("Мұқабаны өшіру", "Удалить обложку")}
            </button>
          </div>
        )}

        {!previewUrl && mode === "edit" && event?.coverUrl && (
          <div className="event-cover-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={event.coverUrl}
              alt={t("Ағымдағы мұқаба", "Текущая обложка")}
            />
            <p className="field-hint">
              {t(
                "Ағымдағы мұқаба сақталады. Ауыстыру үшін жаңа файл таңдаңыз.",
                "Текущая обложка сохранится. Чтобы заменить, выберите новый файл.",
              )}
            </p>
          </div>
        )}

        {uploading && (
          <div className="upload-progress">
            <progress
              max={100}
              value={progress}
              aria-label={t("Мұқабаны жүктеу барысы", "Ход загрузки обложки")}
            />
            <span>{progress}%</span>
          </div>
        )}
      </div>

      {error && <p role="alert">{error}</p>}

      <SubmitButton mode={mode} locale={locale} uploading={uploading} />
    </form>
  );
}
