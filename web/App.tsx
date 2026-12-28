import { useEffect, useState } from "react";
import { ApiError, api, type Me } from "./api.ts";
import { Home } from "./Home.tsx";
import { InvitePage } from "./InvitePage.tsx";
import { NewChallengePage } from "./NewChallengePage.tsx";
import { navigate, usePath } from "./router.ts";

const LOGIN_URL = "/auth/hevy/start";

export function App() {
  const path = usePath();
  const [me, setMe] = useState<Me | null>();
  const [error, setError] = useState("");

  useEffect(() => {
    api.me().then(setMe, (err: ApiError) => (err.status === 401 ? setMe(null) : setError(err.message)));
  }, []);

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
  if (me === null) return inviteToken ? <InvitePage token={inviteToken} me={null} /> : <Welcome />;

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}>Workout Challenge</a>
        <button className="link" onClick={() => api.logout().then(() => setMe(null), () => {})}>
          Log out {me.username}
        </button>
      </header>
      {inviteToken ? (
        <InvitePage token={inviteToken} me={me} />
      ) : path === "/new" ? (
        <NewChallengePage units={me.units} />
      ) : (
        <Home units={me.units} />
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
      <p className="muted small">You can disconnect at any time in Hevy, under Apps and AI plugins.</p>
    </main>
  );
}
