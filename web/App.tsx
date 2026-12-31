import { useCallback, useEffect, useState } from "react";
import { AccountPage } from "./AccountPage.tsx";
import { ApiError, api, type Me } from "./api.ts";
import { Home } from "./Home.tsx";
import { InboxPage } from "./InboxPage.tsx";
import { InvitePage } from "./InvitePage.tsx";
import { NewChallengePage } from "./NewChallengePage.tsx";
import { PrivacyPage } from "./PrivacyPage.tsx";
import { turnOffPush } from "./push.ts";
import { navigate, usePath } from "./router.ts";

const LOGIN_URL = "/auth/hevy/start";

export function App() {
  const path = usePath();
  const [me, setMe] = useState<Me | null>();
  const [error, setError] = useState("");

  useEffect(() => {
    api.me().then(setMe, (err: ApiError) => (err.status === 401 ? setMe(null) : setError(err.message)));
  }, []);

  const [unread, setUnread] = useState(0);
  const countUnread = useCallback(() => {
    api.notifications().then((all) => setUnread(all.filter((n) => !n.readAt).length), () => {});
  }, []);
  const signedIn = Boolean(me);
  useEffect(() => {
    if (!signedIn) return;
    countUnread();
    const onVisible = () => document.visibilityState === "visible" && countUnread();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [signedIn, path, countUnread]);

  async function logOut() {
    // This device must stop getting this person's notifications, but that can't block logging out.
    await turnOffPush().catch(() => {});
    await api.logout().then(() => setMe(null), () => {});
  }

  if (path === "/privacy") return <PrivacyPage />;
  if (error) {
    return (
      <main className="page">
        <p className="error" role="alert">{error}</p>
        <button className="button" onClick={() => location.reload()}>Try again</button>
      </main>
    );
  }
  if (me === undefined) return <main className="page"><p className="muted">Loading…</p></main>;
  const inviteToken = path.match(/^\/i\/([\w-]+)$/)?.[1];
  if (me === null) return inviteToken ? <InvitePage token={inviteToken} me={null} onLogOut={logOut} /> : <Welcome />;

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}>Workout Challenge</a>
        <nav>
          <a className="link" href="/inbox" onClick={(e) => { e.preventDefault(); navigate("/inbox"); }}>
            Inbox{unread > 0 && <span className="count" aria-label={`${unread} new`}>{unread}</span>}
          </a>
          <a className="link" href="/account" onClick={(e) => { e.preventDefault(); navigate("/account"); }}>{me.username}</a>
        </nav>
      </header>
      {inviteToken ? (
        <InvitePage token={inviteToken} me={me} onLogOut={logOut} />
      ) : path === "/account" ? (
        <AccountPage username={me.username} onLogOut={logOut} onDeleted={() => setMe(null)} />
      ) : path === "/inbox" ? (
        <InboxPage onRead={countUnread} />
      ) : path === "/new" ? (
        <NewChallengePage userId={me.id} units={me.units} />
      ) : (
        <Home userId={me.id} units={me.units} />
      )}
    </>
  );
}

function Welcome() {
  return (
    <main className="page welcome">
      <h1>Dare a friend to do your workout</h1>
      <p>Pick the exercises, set the targets and send it over. They do it in Hevy as usual, and you both find out how it went.</p>
      <a className="button primary" href={LOGIN_URL}>Connect with Hevy</a>
      <p className="muted small">For people aged 16 and over. You can disconnect at any time in Hevy, under Apps and AI plugins. <a href="/privacy">Privacy</a></p>
    </main>
  );
}
