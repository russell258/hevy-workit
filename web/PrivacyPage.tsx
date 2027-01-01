const CONTACT_EMAIL = "mistermekdonalds@gmail.com";

export function PrivacyPage() {
  return (
    <main className="page prose">
      <p><a href="/">Workout Challenge</a></p>
      <h1>Privacy</h1>
      <p className="muted">Last updated 2 January 2027</p>
      <p>
        Workout Challenge lets you send a friend a workout to do in Hevy. It is an independent app. It isn't made or
        endorsed by Hevy. We don't show ads, sell data or use analytics.
      </p>
      <p>
        One person runs it and is responsible for your data. For anything about privacy, write
        to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <p>You must be 16 or older to use it. If we learn that someone is younger, we delete their data.</p>

      <h2>What we get from Hevy</h2>
      <ul className="bullets">
        <li><strong>Your account:</strong> user ID, username, weight unit, and whether you have Hevy Pro.</li>
        <li><strong>Your routines:</strong> we count them to see if there is room for a challenge. We create and update one routine and its folder. We never change your own.</li>
        <li>
          <strong>Your workouts:</strong> Hevy tells us each time you finish one, and we read it to see if it was a challenge.
          If it wasn't, we keep only its ID, for 30 days. If it was, we save the sets you did for the challenge's exercises.
        </li>
        <li>
          <strong>Hevy's list of exercises:</strong> so you can pick from it. Hevy's connect screen also says we can change
          exercises and pinned notes, because its permission covers both. We never do.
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

      <h2>Why we may use it</h2>
      <p>European privacy law asks for a legal reason for each use. These are ours:</p>
      <ul className="bullets">
        <li>
          <strong>To provide the app you asked for (contract):</strong> your account, access keys, routines, workouts, challenges,
          inbox, time zone and login cookie. Without these the app can't work.
        </li>
        <li>
          <strong>Because you agreed (consent):</strong> showing a friend your results, and sending notifications to your device.
          You can withdraw either at any time. That doesn't affect what happened before.
        </li>
        <li>
          <strong>To keep the app safe and reliable (legitimate interest):</strong> the cookie that protects the login, and the
          IDs of workouts that weren't challenges, so we don't handle the same one twice.
        </li>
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
        You can also disconnect in Hevy, under Apps and AI plugins. We check once a day, and delete your data when a second
        check confirms it, normally within two days. By then we can no longer empty our routine, so delete it in the Hevy app.
      </p>
      <p>
        Until then we keep your data for as long as you use the app, except the workout IDs mentioned above. You can delete a
        challenge you made on your home page until someone accepts it.
      </p>

      <h2>Your rights</h2>
      <p>You can ask us to:</p>
      <ul className="bullets">
        <li>show you the data we have about you, and give you a copy you can take elsewhere</li>
        <li>correct it, delete it, or limit how we use it</li>
        <li>stop a use that is based on our legitimate interest</li>
      </ul>
      <p>
        Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. It's free, and we answer within a month. We may ask you to
        show that the account is yours. You can also complain to the data protection authority where you live.
      </p>
    </main>
  );
}
