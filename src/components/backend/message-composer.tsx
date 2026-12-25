"use client";

import { useActionState, useState } from "react";
import { sendMessage } from "@/app/message-actions";
import { Submit } from "./submit";

export function MessageComposer({
  peer,
  requestId,
  label,
  send,
  pendingLabel,
  errors,
}: {
  peer: string;
  requestId: string;
  label: string;
  send: string;
  pendingLabel: string;
  errors: Record<"rate" | "unavailable" | "invalid" | "save", string>;
}) {
  const [error, action, pending] = useActionState(sendMessage, null);
  const [draft, setDraft] = useState("");
  const [request, setRequest] = useState(requestId);
  return (
    <form action={action} className="form-panel">
      <input type="hidden" name="peer" value={peer} />
      <input type="hidden" name="request" value={request} />
      <label>
        {label}
        <textarea
          name="body"
          rows={3}
          maxLength={2000}
          required
          readOnly={pending}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setRequest(crypto.randomUUID());
          }}
        />
      </label>
      {error && <p role="alert">{errors[error]}</p>}
      <Submit pendingLabel={pendingLabel}>{send}</Submit>
    </form>
  );
}
