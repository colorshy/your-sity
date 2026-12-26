"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type RefObject,
} from "react";
import { sendMessage } from "@/app/message-actions";
import { maxImageBytes, uploadChunkBytes } from "@/lib/appwrite/media-limits";
import { Submit } from "./submit";

const MAX_ATTACHMENTS = 4;
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
]);
const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

const subscribeHydration = () => () => {};

type AttachmentSelection = {
  id: string;
  file: File;
  mime: string;
  isImage: boolean;
  preview: string | null;
};

export type ComposerReplyTarget = {
  id: string;
  senderName: string;
  excerpt: string;
};

function resolveMime(file: File): string {
  const declared = file.type.trim().toLowerCase();
  if (declared) return declared;
  const dot = file.name.lastIndexOf(".");
  if (dot < 0) return "";
  const ext = file.name.slice(dot + 1).toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "pdf") return "application/pdf";
  if (ext === "txt") return "text/plain";
  return "";
}

function docBadge(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime === "text/plain") return "TXT";
  return "FILE";
}

export function formatBytes(bytes: number, locale: string): string {
  const kk = locale === "kk";
  if (bytes < 1024) return `${bytes} ${kk ? "Б" : "Б"}`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb.toFixed(kb < 10 ? 1 : 0)} ${kk ? "КБ" : "КБ"}`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${kk ? "МБ" : "МБ"}`;
}

export function MessageComposer({
  peer,
  requestId,
  request: controlledRequest,
  onRotateRequest,
  label,
  send,
  pendingLabel,
  errors,
  locale,
  attachmentsEnabled = false,
  replyTarget = null,
  onCancelReply,
  textareaRef,
}: {
  peer: string;
  requestId: string;
  request?: string;
  onRotateRequest?: () => void;
  label: string;
  send: string;
  pendingLabel: string;
  errors: Record<"rate" | "unavailable" | "invalid" | "save", string>;
  locale: string;
  attachmentsEnabled?: boolean;
  replyTarget?: ComposerReplyTarget | null;
  onCancelReply?: () => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = (kk: string, ru: string) => (locale === "kk" ? kk : ru);
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [error, action, pending] = useActionState(sendMessage, null);
  const [draft, setDraft] = useState("");
  const [internalRequest, setInternalRequest] = useState(requestId);
  const [attachments, setAttachments] = useState<AttachmentSelection[]>([]);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const draftInput = useRef<HTMLInputElement>(null);
  const uploadedDraft = useRef("");
  const previewsRef = useRef<string[]>([]);

  const request = controlledRequest ?? internalRequest;
  const rotateRequest = () => {
    if (onRotateRequest) onRotateRequest();
    else setInternalRequest(crypto.randomUUID());
  };

  useEffect(() => {
    previewsRef.current = attachments
      .map((item) => item.preview)
      .filter((url): url is string => Boolean(url));
  }, [attachments]);

  useEffect(() => {
    return () => {
      for (const url of previewsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  function resetUploadedDraft() {
    uploadedDraft.current = "";
    if (draftInput.current) draftInput.current.value = "";
  }

  function handleFiles(files: FileList | null) {
    if (!files || !files.length) return;
    const incoming = [...files];
    if (attachments.length + incoming.length > MAX_ATTACHMENTS) {
      setUploadError(
        t(
          "Бір хабарға 4 тіркемеге дейін қосуға болады.",
          "К одному сообщению можно прикрепить не более 4 файлов.",
        ),
      );
      return;
    }
    const next: AttachmentSelection[] = [];
    for (const file of incoming) {
      const mime = resolveMime(file);
      if (!ALLOWED_MIMES.has(mime)) {
        setUploadError(
          t(
            "Тек JPG, PNG, WebP, PDF және TXT файлдары қолданылады.",
            "Допустимы только файлы JPG, PNG, WebP, PDF и TXT.",
          ),
        );
        return;
      }
      const minSize = mime === "text/plain" ? 1 : 16;
      if (file.size < minSize) {
        setUploadError(
          t(
            "Бос немесе зақымдалған файлды тіркеу мүмкін емес.",
            "Нельзя прикрепить пустой или повреждённый файл.",
          ),
        );
        return;
      }
      if (file.size > maxImageBytes) {
        setUploadError(
          t(
            "Әр файлдың өлшемі 5 МиБ-тан аспауы керек.",
            "Размер каждого файла не должен превышать 5 МиБ.",
          ),
        );
        return;
      }
      const isImage = IMAGE_MIMES.has(mime);
      next.push({
        id: crypto.randomUUID().replaceAll("-", ""),
        file,
        mime,
        isImage,
        preview: isImage ? URL.createObjectURL(file) : null,
      });
    }
    resetUploadedDraft();
    setAttachments((current) => [...current, ...next]);
    setUploadError("");
    setProgress(0);
    rotateRequest();
  }

  function removeAttachment(index: number) {
    const target = attachments[index];
    if (target?.preview) URL.revokeObjectURL(target.preview);
    resetUploadedDraft();
    setAttachments((current) => current.filter((_, i) => i !== index));
    setUploadError("");
    setProgress(0);
    rotateRequest();
  }

  function uploadFailureMessage(status?: number): string {
    if (status === 415) {
      return t(
        "Файл мазмұны форматқа сәйкес келмейді. Басқа файл таңдаңыз.",
        "Содержимое файла не соответствует допустимому формату. Выберите другой файл.",
      );
    }
    if (status === 413 || status === 400) {
      return t(
        "Файл параметрлері жарамсыз (5 МиБ дейін, JPG/PNG/WebP/PDF/TXT).",
        "Недопустимые параметры файла (до 5 МиБ, JPG/PNG/WebP/PDF/TXT).",
      );
    }
    if (status === 429) {
      return t(
        "Тым көп сұрау. Кейінірек қайталаңыз.",
        "Слишком много запросов. Попробуйте позже.",
      );
    }
    if (status === 409) {
      return t(
        "Бұл пайдаланушыға тіркеме жіберу уақытша қолжетімсіз.",
        "Отправка вложений этому пользователю недоступна.",
      );
    }
    return t(
      "Тіркемені жүктеу мүмкін болмады. Қайта көріңіз немесе файлды алып тастаңыз.",
      "Не удалось загрузить вложение. Повторите попытку или уберите файл.",
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!attachmentsEnabled || attachments.length === 0) {
      if (draftInput.current) draftInput.current.value = "";
      return;
    }
    if (uploadedDraft.current) {
      if (draftInput.current) draftInput.current.value = uploadedDraft.current;
      return;
    }
    event.preventDefault();
    if (uploading || !draftInput.current) return;
    const form = event.currentTarget;
    const draftId = crypto.randomUUID().replaceAll("-", "");
    const totalBytes = attachments.reduce(
      (sum, item) => sum + item.file.size,
      0,
    );
    let uploadedBytes = 0;

    setUploading(true);
    setProgress(0);
    setUploadError("");

    try {
      for (const [position, item] of attachments.entries()) {
        const fileId = crypto.randomUUID().replaceAll("-", "");
        for (
          let start = 0;
          start < item.file.size;
          start += uploadChunkBytes
        ) {
          const end = Math.min(start + uploadChunkBytes, item.file.size);
          const response = await fetch("/api/messages/upload", {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "x-city-peer": peer,
              "x-city-draft": draftId,
              "x-city-file": fileId,
              "x-city-name": encodeURIComponent(item.file.name),
              "x-city-position": String(position),
              "x-city-total": String(item.file.size),
              "x-city-start": String(start),
              "x-city-mime": item.mime,
            },
            body: item.file.slice(start, end),
          });
          if (!response.ok) {
            setUploadError(uploadFailureMessage(response.status));
            setUploading(false);
            return;
          }
          uploadedBytes += end - start;
          setProgress(
            totalBytes > 0
              ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100))
              : 100,
          );
        }
      }
      uploadedDraft.current = draftId;
      draftInput.current.value = draftId;
      setProgress(100);
      setUploading(false);
      form.requestSubmit();
    } catch {
      setUploadError(uploadFailureMessage());
      setUploading(false);
    }
  }

  const busy = pending || uploading;
  const activeAlert = uploadError || (error ? errors[error] : "");

  return (
    <form
      action={action}
      onSubmit={handleSubmit}
      className="form-panel message-composer"
    >
      <input type="hidden" name="peer" value={peer} />
      <input type="hidden" name="request" value={request} />
      <input type="hidden" name="draft" ref={draftInput} defaultValue="" />
      {replyTarget && (
        <>
          <input type="hidden" name="reply_to" value={replyTarget.id} />
          <div className="composer-reply-bar" role="status">
            <div className="composer-reply-text">
              <strong>
                {t("Жауап:", "Ответ:")} {replyTarget.senderName}
              </strong>
              <span>{replyTarget.excerpt}</span>
            </div>
            <button
              type="button"
              className="composer-reply-cancel"
              onClick={() => onCancelReply?.()}
              disabled={busy}
            >
              {t("Жауапты болдырмау", "Отменить ответ")}
            </button>
          </div>
        </>
      )}
      <label>
        {label}
        <textarea
          ref={textareaRef}
          name="body"
          rows={3}
          maxLength={2000}
          required={attachments.length === 0}
          readOnly={busy}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setUploadError("");
            rotateRequest();
          }}
        />
      </label>
      {attachmentsEnabled && (
        <div className="composer-attachments">
          <label className="composer-attach-label">
            <span>
              {t(
                "Файл қосу (4-ке дейін, 5 МиБ дейін)",
                "Прикрепить файлы (до 4 шт., до 5 МиБ)",
              )}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,.pdf,.txt,.jpg,.jpeg,.png,.webp"
              multiple
              disabled={!hydrated || busy || attachments.length >= MAX_ATTACHMENTS}
              onChange={(event) => {
                handleFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
          {attachments.length > 0 && (
            <ul className="attachment-preview-list">
              {attachments.map((item, index) => (
                <li key={item.id} className="attachment-chip">
                  {item.isImage && item.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.preview}
                      alt={item.file.name}
                      className="attachment-chip-thumb"
                    />
                  ) : (
                    <span className="attachment-chip-badge" aria-hidden="true">
                      {docBadge(item.mime)}
                    </span>
                  )}
                  <span className="attachment-chip-meta">
                    <span className="attachment-chip-name">
                      {item.file.name}
                    </span>
                    <small>{formatBytes(item.file.size, locale)}</small>
                  </span>
                  <button
                    type="button"
                    className="attachment-chip-remove"
                    disabled={busy}
                    aria-label={`${t("Тіркемені өшіру", "Удалить вложение")}: ${item.file.name}`}
                    onClick={() => removeAttachment(index)}
                  >
                    {t("Тіркемені өшіру", "Удалить вложение")}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {uploading && (
            <div className="upload-progress" role="status">
              <progress
                max={100}
                value={progress}
                aria-label={t("Жүктеу барысы", "Ход загрузки")}
              >
                {progress}%
              </progress>
              <span>
                {t("Файлдар жүктелуде", "Загрузка файлов")} · {progress}%
              </span>
            </div>
          )}
        </div>
      )}
      {activeAlert && <p role="alert">{activeAlert}</p>}
      <Submit
        disabled={uploading}
        pendingLabel={uploading ? t("Жүктелуде…", "Загружаем…") : pendingLabel}
      >
        {send}
      </Submit>
    </form>
  );
}
