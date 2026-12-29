import { useEffect, useState } from "react";
import { formatDue } from "../src/challenges/format.ts";
import { api, type Notification } from "./api.ts";
import { PushSetup } from "./PushSetup.tsx";

export function InboxPage({ onRead }: { onRead: () => void }) {
  const [items, setItems] = useState<Notification[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    api.notifications().then(
      (loaded) => {
        setItems(loaded);
        const unread = loaded.filter((n) => !n.readAt).map((n) => n.id);
        if (unread.length) api.markRead(unread).then(onRead, () => {});
      },
      (err: Error) => setError(err.message),
    );
  }, [onRead]);

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <main className="page">
      <h1>Inbox</h1>
      <PushSetup />
      {error && <p className="error" role="alert">{error}</p>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <p className="empty">Nothing yet. News about your challenges will appear here.</p>}
      <ul className="stack">
        {items?.map((n) => (
          <li key={n.id} className={n.readAt ? "card" : "card unread"}>
            <div><h2>{n.title}</h2><p>{n.body}</p></div>
            <p className="muted small">{!n.readAt && <strong>New · </strong>}{formatDue(new Date(n.createdAt), timeZone)}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
