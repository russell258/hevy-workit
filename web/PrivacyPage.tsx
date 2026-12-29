const CONTACT_URL = "https://github.com/russell258/hevy-workit/issues";

export function PrivacyPage() {
  return (
    <main className="page prose">
      <p><a href="/">Workout Challenge</a></p>
      <h1>Privacy</h1>
      <p className="muted">Last updated 29 December 2026</p>
      <p>
        Workout Challenge lets you send a friend a workout to do in Hevy. It is an independent app. It isn't made or
        endorsed by Hevy. We don't show ads, sell data or use analytics.
      </p>

      <h2>What we get from Hevy</h2>
      <ul className="bullets">
        <li><strong>Your account:</strong> user ID, username, weight unit, and whether you have Hevy Pro.</li>
        <li><strong>Your routines:</strong> we count them to see if there is room for a challenge. We create and update one routine and its folder. We never change your own.</li>
        <li>
          <strong>Your workouts:</strong> Hevy tells us each time you finish one, and we read it to see if it was a challenge.
          If it wasn't, we keep only its ID, for 30 days. If it was, we save the sets you did for the challenge's exercises.
        </li>
        <li><strong>Access keys</strong> that let us do this, stored encrypted. We never see your Hevy password.</li>
      </ul>

      <h2>What we store besides that</h2>
      <ul className="bullets">
        <li>The challenges you make and accept, your notifications, and what you chose to share with whom.</li>
        <li>Your time zone, to show the right deadline.</li>
        <li>If you turn on notifications, the address your browser gives us for sending them.</li>
        <li>One cookie that keeps you logged in, and one that protects the login itself.</li>
      </ul>

      <h2>Who sees it</h2>
      <ul className="bullets">
        <li>
          <strong>The friend who challenged you</strong> sees your username, how the challenge is going, and whether you hit each
          target. They see your actual sets and weights only if you agree. You can change this or stop sharing on your home page.
        </li>
        <li><strong>Anyone with an invite link</strong> can see that challenge and the username of whoever made it, until it is accepted or expires.</li>
        <li><strong>Railway</strong> hosts the app and its database.</li>
        <li><strong>Your browser's notification service</strong> (such as Apple, Google or Mozilla) passes on notifications. Their text is encrypted.</li>
      </ul>

      <h2>Deleting your data</h2>
      <p>
        Open <a href="/account">your account</a> and choose <strong>Delete my data</strong>. It is deleted straight away, including what
        your friends could see. Hevy doesn't let us delete a routine, so we empty ours and you can delete it in the Hevy app.
      </p>
      <p>
        You can also disconnect in Hevy, under Apps and AI plugins. We check once a day, and delete your data a week after
        we lose access, in case you want to come back.
      </p>

      <h2>Questions</h2>
      <p>Ask on <a href={CONTACT_URL}>the project's GitHub page</a>. Posts there are public, so leave out anything personal.</p>
    </main>
  );
}
