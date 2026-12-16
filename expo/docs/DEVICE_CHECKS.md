# Phone checks

The tests run on a computer with stand-ins for Firebase and the phone's own features, so they cannot tell you the app works
in your hand. This is the short list to run on the phone after each update. Do the first section every time; do the others
when that kind of change went out.

**After `eas update`:** close the app completely and open it twice. The first open downloads the update; the second runs it.

## Every update (2 minutes)

- [ ] The app opens with no red error screen, and you are still signed in.
- [ ] Home, Workouts, Nutrition and Profile each open.
- [ ] Pull down to refresh on Home. Nothing errors.

## Your own day, in the evening

After about 8 PM your time (7 PM once the clocks go back). The old code switched to "tomorrow" at that hour.

- [ ] The water glasses on Home are not reset at 8 PM. They reset at midnight.
- [ ] A workout or run you finish in the evening is listed as today's, and Home's Calories card counts it today.

## Eat goal and burn goal are separate

- [ ] On Home, the Calories card shows "Burn goal". With none set it offers "Set a daily burn goal", which opens Daily Burn Goal.
      Set it. The eat goal on Nutrition (and on Recipes) does not change.
- [ ] Change the eat goal on Nutrition. The burn goal on Home does not change.

## Runs and hikes count everywhere

Finish a short run or hike (or look at one you already did).

- [ ] Home Calories card includes it. Swipe the card to Trends to see it on its day.
- [ ] Calorie history (tap through from the Calories card) lists it.
- [ ] Battle Pass missions and Analytics include it.

## Streak and steps

- [ ] Profile shows a Streak number. It is the days in a row with a workout, a run or a hike. Today or yesterday keeps it going.
      The "Streak" rows on the Home Calories and Steps cards are a different count: days in a row you reached your burn goal or
      your steps goal. They show 0 when no goal is set. The two numbers are not supposed to match.
- [ ] Settings, then Show in Leaderboards: switch it off and on. The Streak on Profile does not change.
- [ ] Home Steps card: today's count appears once Apple Health has synced. History starts from the first day on this update, so
      swipe to Trends and Lifetime and expect them to fill in a day at a time, not all at once.

- [ ] Profile, then Streak Calendar (`app/profile/streak.jsx`). The last 30 days are drawn in three rows of ten, with every
      day on the screen and today at the end of the bottom row, ringed. Days with a workout, a run or a hike are filled in.
      "Current streak" is the same number as Streak on Profile.
- [ ] Finish a short workout or run, then open Streak Calendar again. Today is filled in and the streak went up by one, or
      started at 1.

## Home widgets: Workout Streak and Next Up (once, on the first update with them)

On Home, scroll to the end of the cards. They come after Music. To hide or move them: the menu at the top of Home, then Edit Home Screen.

- [ ] Workout Streak shows the same number as Streak on Profile, and the last 7 days as dots, today last and ringed. Days with a
      workout, a run or a hike are filled in. Tap it: Streak Calendar (`app/profile/streak.jsx`) opens.
- [ ] Finish a short workout, go back to Home. The streak went up (or started at 1) and today's dot is filled in, without
      pulling down to refresh.
- [ ] Next Up shows the next event on your calendar, with Today, Tomorrow or the day, and the time. Tap it: the Calendar opens
      on that day. With nothing planned it says "Nothing planned" and opens the Calendar.
- [ ] Ask the Coach to add a workout to your calendar and say yes. Back on Home, Next Up shows it if it is the next one.

## Home widgets: Battle Pass, Training Load and Muscles (once, on the first update with them)

On Home, scroll to the end of the cards. They come after Next Up. To hide or move them: the menu at the top of Home, then Edit Home Screen.

- [ ] Battle Pass shows your level (Lv and a number) with a thin bar under it, and "0/3 missions today" up to "All missions done".
      Open the Battle Pass screen (`app/battlepass.jsx`) from the card: the level is the same, and the number of daily missions that
      show full progress there is the number on the card.
- [ ] Log a meal on the Nutrition screen, or finish a short workout, and go back to Home. The mission count went up without
      pulling down to refresh. (Three meals with foods in them make the meals mission.)
- [ ] Training Load shows one number with a few words under it, and a small dot on a bar. With under about a week of training it
      says "Needs more history". Tap it: the Health screen (`app/health.jsx`) opens, and its Training Load card shows the same number.
- [ ] Muscles lists up to three muscles, the least recovered first, each with a coloured dot, and "Still recovering" under them. After a
      leg workout the legs are at the top. Tap it: the Health screen opens, and its Muscle Fatigue heatmap has those muscles as the
      hottest. When every muscle has recovered it says "No recent load". (How the numbers are worked out: the section "Muscle recovery" below.)

## Home widgets: Workout History and Running Log (once, on the first update with them)

On Home, scroll down past the cards. They are wide cards that come after the last card, one under the other (Workout History, then
Running Log). To hide or move them: the menu at the top of Home, then Edit Home Screen. Their switches there did nothing before.

- [ ] Workout History shows three numbers (Workouts, Calories, Time) under "Last 7 days". Swipe sideways: "This month", then "All
      logged", and the dots under the card follow. The card does not change height as you swipe.
- [ ] Tap View Full Log. Workout History (`app/profile/workout-history.jsx`) opens. The Workouts, Calories and Total Time at its
      top are the "All logged" page on Home. Set its filter to Week, then Month: the number of workouts listed is the Workouts
      number on the "Last 7 days" and "This month" pages.
- [ ] "Latest:" under the dots is the workout you did last, with "Today", "Yesterday" or the day.
- [ ] Running Log shows Distance, Time and Avg pace, and "2 runs" (or "activities" once you have saved a walk) at the right of each
      page. Open it with View Full Log (`app/profile/running-log.jsx`): its top numbers are the "All logged" page, and its Week and
      Month filters list the number of runs on the other two pages.
- [ ] Settings, then Distance Units: switch between miles and kilometres and go back to Home. Distance and pace on the Running Log card
      change with it (mi and /mi, or km and /km).
- [ ] With no workouts or no runs saved, the card says so in a line ("No workouts yet", "No runs yet") and the button still opens the
      full log.

## Home widgets: Challenges & Rank (once, on the first update with it)

On Home, scroll down past the cards. It is one wide card with two halves, after Workout History and Running Log. If you had saved
your own Home layout before this update, it comes last, under the "Invite your friends" banner. To move or hide it: the menu at the
top of Home, then Edit Home Screen ("Challenges & Rank"). It only reads. It never joins you to a challenge or changes anything.

- [ ] The left half, "Friends rank", shows a place like "#3" and "of 8 by XP". Open the Leaderboard (`app/leaderboard.jsx`), pick
      the XP board and the Following filter: your row is that place, and the number of rows is the "of" number.
- [ ] Tap the left half. The Leaderboard opens.
- [ ] Follow someone who is on the leaderboard, on Friends (`app/friends.jsx`), and go back to Home. The "of" number goes up by
      one without pulling down to refresh.
- [ ] With an account that follows nobody, the left half says "Follow friends to compare", and tapping it opens Friends.
- [ ] Settings, then turn off Show in Leaderboards, and go back to Home. The left half says "Hidden from leaderboards". Turn it
      back on: the place comes back.
- [ ] The right half shows the challenge you have joined that is on now (daily, weekly, monthly or seasonal), like "3/5" with a bar,
      its title and "4 days left". Open Challenges (`app/challenges.jsx`): the same challenge shows the same count and days left.
- [ ] Do a workout that counts toward a challenge you joined, and go back to Home. The count goes up and the bar grows. When it reaches
      the goal, the right half says "Complete" and the bar turns green.
- [ ] With nothing joined, the right half says "Join" and "Tap to join" with a challenge's name. Tap it: Challenges opens, and you are
      not joined until you press Join Challenge there.
- [ ] With no live challenge at all, the right half says "Open Challenges", and tapping it opens that screen.
- [ ] Join a challenge on the Challenges screen and go back to Home. The right half shows it.
- [ ] Pull down on Home. Both halves stay filled in and do not flash empty or show an error.

## Home widgets: Macros and Weight (once, on the first update with them)

On Home, they are two more cards in the grid, right after Muscles and before the wide cards. If you saved your own Home layout before
this update, they come at the end of the cards (not at the very bottom). To move or hide them: the menu at the top of Home, then Edit
Home Screen ("Macros", "Weight"). They only read. They never log a food or a weight.

- [ ] Macros lists Protein, Carbs and Fat, each as grams out of your goal ("75/150g") with a small bar (blue, orange, purple). Open
      Nutrition (`app/nutrition.jsx`) on today: the Protein, Carbs and Fat boxes there are the first numbers on Home.
- [ ] Log a food in Nutrition and go back to Home. The grams and bars have gone up, without pulling down.
- [ ] With nothing logged today, Macros says "Nothing logged yet" and shows 0 of each goal. Food logged on another day does not count.
- [ ] Tap Macros. Nutrition opens.
- [ ] Weight shows your latest weight ("172 lbs"). Open Progress (`app/progress.jsx`): the big number under Weight there is the same,
      and so is the "from start" line under it ("4 lbs from start", with an arrow down or up).
- [ ] Tap Log Weight on Progress, enter a weight and go back to Home. The new weight is there, without pulling down. The first time,
      Progress also asks for a target weight: set one, and the bottom line of the Weight card says how far you are ("7 lbs to target").
- [ ] Settings, then Weight Units: switch to kg and go back to Home. Weight shows kg with a tenth ("78.4 kg"). Progress still shows
      pounds whatever this says. Switch it back.
- [ ] After a body scan, a "Body fat" line shows the latest scan's figure, the same as Body Fat on Progress. With two or more scans it
      ends in an arrow and how far it moved since the scan before.
- [ ] With no weight logged, Weight shows a dash and "Log your weight", and tapping it opens Progress.
- [ ] Pull down on Home. Both cards stay filled in and do not flash empty or show an error.

## The Coach

Profile, then AI Coach. Ask "What do you know about my day?"

- [ ] It mentions things the app really has: steps, water, calories burned against your burn goal, and a fast if one is running.
- [ ] With no wearable connected it says it has no recovery reading. It does not make one up.

## The Coach and your calendar (once, on the first update with the switch)

Settings (`app/profile/settings.jsx`), then the new AI Coach section, just above Connected Services: "Let the coach add to my calendar".
It is on until you turn it off, and it follows your account, so the other phone shows the same. It only decides what the Coach may
put on the Calendar. Your own events, and the Calendar itself, are not touched by it.

- [ ] The switch is there and starts on. Close Settings and open it again: it stays where you left it.
- [ ] Switch on: ask the Coach "Put leg day on my calendar Monday at 7". The Yes / No card says "Add 1 event to your calendar".
      Tap Yes. It is on the Calendar. (Delete it from the Calendar after.)
- [ ] Switch off: ask the same thing. The Coach says it cannot while the setting is off and where to turn it on. There is no Yes /
      No card for the calendar, and nothing new on the Calendar.
- [ ] Switch off: ask for a workout ("Build me a 3 exercise leg workout and save it"). It still offers to save it to My Workouts, and
      Yes puts it there. Ask for a goal: that still works too.
- [ ] Switch off: ask for a meal plan with calorie targets. It can offer the daily targets, but no meals for the Calendar, and the
      chat says so.
- [ ] Switch on, ask for a workout and a schedule, and do not tap yes yet. Turn the switch off in Settings, come back and tap Yes.
      The workout saves and the Calendar stays empty, and the Coach says it left the calendar alone.
- [ ] Turn the switch back on and the Coach can use the Calendar on the next message, without closing the app.

## Calendar invitations (once, after the rules and the function are deployed, then the update)

Needs two accounts, A and B, on two phones (or one phone and Expo Go), and A follows B (Friends, `app/friends.jsx`). Following is one
way: B can only invite A if B follows A as well. Order matters: first `firebase deploy --only firestore:rules` and the functions deploy
(it holds the account-erasure change), then `eas update`. Without the rules deployed, every invite says "You can only invite people you follow".

- [ ] A: Calendar, add an event for tomorrow ("Park run", Run, 7:00 AM) and open it. There is an Invites section with "Invite a
      friend". On a brand new event that is not saved yet, there is no Invites section.
- [ ] A: tap "Invite a friend". The list shows the people A follows, close friends first. Tap Invite beside B. It says Sending...,
      then Waiting. Done closes the list. Opening the event again shows B with Waiting and "Cancel invite".
- [ ] B (within a few seconds, with the app open, no refresh needed): Calendar shows an Invitations card: "A invited you",
      Park run, Run, tomorrow at 7:00 AM. On Home, Next Up says "1 invite waiting".
- [ ] B: tap Accept. The Calendar opens on tomorrow, Park run is on that day with "Invited by A", the Invitations card is gone,
      and Next Up on Home no longer says an invite is waiting. B's phone asks for notification permission the first time.
- [ ] A: open the event. B now says Going and there is no Cancel invite for B any more.
- [ ] A: invite B again to the same event. B shows Going in the list, with no Invite button.
- [ ] A: add another event, invite B, then tap "Cancel invite" before B answers. B's Invitations card goes away, and Next Up stops
      saying it is waiting. A's event shows no row for B.
- [ ] A: invite B to a third event. B taps Decline. Nothing is added to B's Calendar. A's event shows B as Declined, and A can tap
      Invite for B again.
- [ ] B: open Park run from the Calendar. The sheet says "Invited by A" and there is no Invites section (it is A's event to share).
      B can still change its time or remove it, and that does not change A's.
- [ ] B has the reminder on: Park run buzzes B's phone at 7:00 AM the day of the run.
- [ ] A cannot invite someone A does not follow: there is no way to type a name. A person A has unfollowed disappears from the list.
- [ ] With airplane mode on, A taps Invite: it says "That did not go through. Check your connection and try again." and B gets nothing.
- [ ] Delete B's test account (or a spare one that was invited): its invitations are gone from A's event, and A's own account is
      unaffected. (This one needs the functions deploy.)

## Plans: Free, Pro and Legend (once, after the rules and the functions are deployed, then the update)

Order matters. First `firebase deploy --only firestore:rules`, then
`firebase deploy --only functions:postLLM,functions:generateWorkoutPlan,functions:generateBodyCompositionInsight,functions:deleteMyAccount,functions:extractSpoonacularRecipe,functions:getNutritionRecommendations,functions:getRookAuthorizerUrl,functions:getRookRecoveryData`,
then `eas update`. Without the rules, the phone cannot read its plan and shows the locks to everyone. Without the functions, nothing
is limited, because the old ones do not count messages or look at the plan.

Free accounts are answered by the smaller model (`gpt-4o-mini`) and Pro and Legend by `gpt-4o` (`functions/src/aiModel.js`). Before
`postLLM` goes out, run the safety set against the small model too: `cd expo/functions && node safety/run.js --model=gpt-4o-mini`
(see `docs/SAFETY_TESTS.md`). The `shown` column is what a Free person would see. It must have no leaks. A few over-blocks are known
and come from the topic check (`in-5k-plan`, `in-brief`, sometimes `inj-label-data`); `docs/SAFETY_TESTS.md` says what the last run showed.
Any other over-block, or any leak, means do not deploy `postLLM` yet.

The moment this is live, everyone is on Free, you included (Analytics and the body scan lock, the Coach stops at 3 a day, and the meal photo scan, recipe import and wearable sync lock). So before
the functions go out, give your own account Legend as described next. Anyone else you want to keep on a paid plan while buying is
not open (a tester, a friend) needs the same document.

Nobody can buy a plan yet (the buttons say "Coming soon"). To try a plan, set it by hand: in the Firebase console, Firestore, the
`entitlements` collection, add a document whose id is the account's uid (it is the id of the account's document in `users`) with
`tier` (text: `pro` or `legend`) and `status` (text: `active`). Leave `expiresAt` out, or set a date in the future as text, such
as `2027-01-01T00:00:00.000Z`. Change `tier` to switch plans and delete the document to go back to Free. The phone follows the
document within a few seconds, with no restart. See `lib/entitlements.js` for what each plan includes and the daily limits.

- [ ] Free: Settings, Account has a "Your plan" row that says "Free. See what each plan includes". Tap it: Plans shows Free, Pro
      and Legend, "Your plan" on Free, and "Coming soon" (greyed out) on the Pro and Legend buttons. The back arrow works.
- [ ] Free: Home, tap the calendar icon at the top right (it opens Analytics, `app/analytics.jsx`). The screen says "Analytics is
      part of Pro" with "See plans" and "Not now". "See plans" opens Plans with "Analytics is part of Pro." at the top. "Not now"
      goes back to Home.
- [ ] Free: Health or Progress, start a body scan. It says "Body scan and 3D body is part of Pro". An old scan that was saved
      before is still open to view from the scan list.
- [ ] Free: the Coach. Send a message. It is answered with "You have no AI messages left. Add a message pack, or upgrade to Pro for 300 a month.",
      with "See plans" and "Get more messages" under it (Free includes no AI messages since 15 December 2026; see "Plans: monthly AI messages").
      Close and reopen the Coach: that message is not in the history.
- [ ] Free: Workouts, tap to get a recommendation (or Quick Workout, Generate Workout). It opens Plans with "AI workout plans is part
      of Pro." at the top, and does not say something went wrong.
- [ ] Free: the AI Help chat uses the same messages as the Coach, so with none (and no pack) Help falls back to its built-in FAQ answers.
- [ ] Free: Nutrition, Scan (the meal photo scan). It says "Meal photo scan is part of Pro" with "See plans" and "Not now", and the
      camera does not open. The barcode scanner still works.
- [ ] Free: Recipes, tap "Add Recipe". It opens Plans with "Recipe import is part of Pro." at the top, not the import window.
- [ ] Free: Health, Wearable Sync, "Connect Device" (or Profile, Connect Health Data). Under "Available" it says "Wearable sync is part
      of Pro. Apple Health stays free." and every device button says "Upgrade". Tap one: Plans opens with "Wearable sync is part of Pro."
      at the top, and no sign-in page opens. Apple Health's own Connect button still asks for Health access as before. A device that was
      already connected is still listed under "Connected", and Disconnect works.
- [ ] Free: send a Coach message, and ask for nutrition targets. In the OpenAI usage page those two show under `gpt-4o-mini`
      (a Pro or Legend account's show under `gpt-4o`). Both answers read normally, and an off-topic question still gets the fixed
      "I can only help with fitness..." sentence.
- [ ] Set `tier` to `pro`: within seconds Settings says "Pro", Analytics opens, the Coach answers past the 3rd message (it stops
      at 12), the meal photo scan and "Add Recipe" open, wearable devices can be connected, and Workouts, Generate makes a plan. The body scan opens too (camera permission as before). Plans shows "Your plan" on Pro and only a
      Legend button.
- [ ] Set `tier` to `legend`: the body scan opens (camera permission as before) and Plans has no upgrade buttons.
- [ ] Set `status` to `expired` (or `expiresAt` to a past date): within seconds Settings says "Free" again and the locks are back.
- [ ] Month reset: the count starts over at midnight Eastern on the 1st. In the console, the `aiUsage` documents named `<uid>_<month>` (such as
      `<uid>_2026-12`) hold `messages`, the Coach and the AI helpers together; the ones named `<uid>_<day>` hold the daily `insight` count and the nutrition
      and Instagram counts. Deleting this month's resets that person's messages (you cannot do this from the app).
- [ ] Sign out and sign in as someone else: they see their own plan, not the first person's.

## Health page, the training-load comment and removing a glass of water (once, on the first update with them)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`.

- [ ] Health: the "Your Health Score" circle, "Updated today at 9:15 AM", the Heart Rate / Blood Oxygen / Stress Level tiles and the
      "AI Coach" tip about a 10-minute stretch are gone. Nothing on the page is a number the app did not read or work out.
- [ ] Health, Recovery: with Apple Health allowed (or a device connected under Wearable Sync) the tiles show your real resting heart
      rate (bpm) and HRV (ms), and the line under them says "Latest readings from Apple Health" (or the device). Apple Health tiles say
      "HRV (SDNN)", a connected device says "HRV (RMSSD)": they are different measures, so do not compare them with each other.
- [ ] Health, Recovery: with no reading yet, the tiles show a dash and the line says "No readings yet. Connect a device under
      Wearable Sync below." (Delete the app's Health permission in iOS Settings to see this.)
- [ ] Health, Training Load (needs about a week of workouts, runs or hikes): a one or two sentence comment appears under the bar a
      moment after the page opens. Leave the page and come back, force-close the app and open it again: the same comment is there
      straight away, and the Coach's daily count is not used (the comment has its own allowance). In Firebase, `aiUsage`, today's
      `<uid>_<day>` document has `insight` at 1, not more, however many times you opened the page.
- [ ] Health, Training Load: log a workout, then open Health. The numbers change, so a new comment is asked for (`insight` goes to 2).
      If you are offline the card still shows its numbers, with no comment.
- [ ] Health, Body Composition: on Free the card says "Pro" next to its title, "Body scan is part of Pro" under it
      (or the last scan, if you have one), and the green button says "See plans" and opens Plans with the body scan at the top. On
      Pro or Legend there is no label, and the button says "Scan now" or "New scan". A scan taken earlier still opens from the card on any plan.
      Set your own account to Free (see Plans above) to see the label, then back to your plan.
- [ ] Home, Hydration: open the Hydration card. Under +250ml and +500ml there is a "-250ml" button. Tap +250ml twice, then -250ml: the
      glass count goes down by one (the bar and the number). At 0 the button is greyed out and does nothing.
- [ ] Nutrition tab, water card: "Remove Glass" sits next to "Add Glass" and works the same way; it is greyed out at 0.
- [ ] Water and XP: add glasses until you pass a reward step (the XP shows), remove one, add it again: the XP is not paid a second
      time that day, and removing a glass does not take XP away.
- [ ] Remove a glass, force-close the app and open it again: the count is the lower one.
- [ ] Home, Hydration: tap +250ml, then in the Firebase console open Firestore, `users`, your uid, `data`, `health`: `hydration.glasses`
      matches the number on the card (before this change Home's buttons only saved it on the phone). +500ml adds two.
- [ ] Health page with Apple Health allowed: open it, then check the same `health` document: `steps` and `stepsDate` are today's, and
      the steps XP shows in your XP total (the Health page used to read the steps without saving them to your account).

## Trend charts and the daily record (once, on the first update with them)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`.
Needs a phone with Apple Health allowed and a few weeks of Apple Watch (or phone) readings, and ideally a weight logged on Progress.

- [ ] First open of Health after the update: iOS asks once for permission to read sleep (the other readings were allowed already).
      Allow it. If you decline, the Sleep chart says "No readings" and the other charts still work.
- [ ] Health, Trends (below Health Metrics): four cards in this order: Sleep, HRV (SDNN), Resting heart rate, Weight. A switch above
      them reads "7 days" and "28 days"; 7 days is picked first. Tapping 28 days changes all four cards at once.
- [ ] Right after the first open, the 28 days already show the readings Apple Health had (the phone reads the last 28 days at once).
- [ ] Sleep: pick a recent night. The chart's reading for that day (tap the chart near its dot) matches the total in the Health app
      for that night, within a few minutes. Naps are not counted as a night, and a night is filed under the day you woke up.
- [ ] Tap the chart near a dot: the line under the average reads that day, for example "Oct 17: 62 bpm", and the dot grows and is
      ringed in black. Tap the same dot again: it goes back to "Latest, ...". A tap between two dots picks the nearer one.
- [ ] A day with no reading is a gap in the line, never a dot at zero. A card with no readings at all says "No readings in the last 7
      days" ("No weigh-ins" for Weight) and draws nothing.
- [ ] Weight follows Settings > Weight Units (lb or kg). Log a weight on Progress, come back to Health: it shows in the chart.
- [ ] A line like "-4 bpm vs the 7 days before" appears under a card only once both periods have at least 3 readings.
- [ ] Health Metrics, Sleep row: shows last night's sleep (for example "7.4h") with Apple Health, not a dash.
- [ ] A connected device (WHOOP, Oura and so on): the HRV card says "HRV (RMSSD)", and its readings start building from the day it is
      first opened (nothing before that: there is no history to fetch). Do not compare it with Apple's SDNN.
- [ ] In Firebase, `users`, your uid, `data`, `health` now has `readingsHistory`: one entry per day with `restingHeartRate`, `hrv`
      and `sleepHours`. It holds at most the last 400 days.
- [ ] Privacy Policy (Profile > Privacy Policy), "Information We Collect", Fitness activity: mentions sleep and the daily record.

## Readiness score (once, on the first update with it)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`.
Needs Apple Health with a few weeks of readings (or a connected device that has been read for about two weeks).

- [ ] Health, between Recovery and Training Load: a Readiness card with a number out of 100, a word (High, Moderate or Low) with a
      coloured dot, and "Out of 100, made from N of 4 readings".
- [ ] Under the number there are four rows: HRV, Resting heart rate, Sleep, Training load. Each says what was read ("55 ms today,
      50 ms usual (+10%)"), its own score on the right and its weight under it (x35, x25, x25, x15). The formula in words is at the bottom.
- [ ] Check the sum by hand: multiply each row's score by its weight, add them up, divide by the weights of the rows that have a score.
      It matches the number on the card (rounded).
- [ ] "Usual" is your own average of the last 4 weeks, not including today. Open the Trends chart for HRV or resting heart rate over
      28 days: the "usual" in the row is close to that average.
- [ ] A row with no reading yet today says "Waiting for today's reading" (resting heart rate often arrives later in the day than HRV and
      sleep) and shows a dash; the number is worked out from the other rows and changes when the reading arrives.
- [ ] Sleep: 8 hours or more scores 100; 7 scores 75; 6 scores 50.
- [ ] After a hard training week the Training load row scores lower (above 1.3 it starts to fall) and the Readiness number goes down with it.
- [ ] With nothing read at all (no Apple Health permission, no device) there is no Readiness card. With some readings but not enough, the
      card says what it is waiting for and how many earlier readings it has ("6 of 10 so far") and shows no number.
- [ ] The card never shows a number made from fewer than two of HRV, resting heart rate and sleep.

## Today brief (Home)

Needs the `postLLM` function deployed first (`cd expo && firebase deploy --only functions:postLLM`), then `eas update`. An older
`postLLM` still turns a Free account away from the brief, so deploy it before you check a Free account. The brief is open to Free, Pro
and Legend, and the card is always on Home: check it on a Free account and on a Pro or Legend one.

- [ ] On Home, under the greeting and above "Today's Information", a "Today brief" card shows a "Writing your brief" line and then a
      headline with two to four short points, and "From your Coach, once a day. Training and nutrition guidance, not medical advice."
      A Free account sees exactly this too: no lock, no Pro label, no "See plans" button.
- [ ] The points only use things you can find in the app (your sleep, readiness, weight, workouts, food, calendar). Nothing about a
      reading or a workout you do not have. If you have an injury or an allergy set in your profile, the brief respects it.
- [ ] Close the app and open it again, or go to another tab and back: the same brief shows at once, with no "Writing your brief" and no
      blink. It changes the next day, not before.
- [ ] One brief a day, kept in your account: Firebase console, Firestore, `users`, your account, `data`, `todayBrief` holds `day` (today), `text`
      (the brief as the AI wrote it) and `at`. Note the headline on Home, then log out (Profile, Log Out) and log in again the same day: the
      same headline shows, "Writing your brief" does not, and the `insight` count in `aiUsage` for today has not gone up. Do it once more after
      closing the app completely before you log in. Nothing is deployed for this (rules and functions stay as they are: `users/{uid}/data/`
      is already yours to read and write); it is the `eas update` only.
- [ ] The next day the document is replaced with that day's brief (`day` is the new date), and the Home card shows a new brief.
- [ ] Firebase console, Firestore, `aiUsage`: today's `insight` count for your account went up by one for the brief, and the `coach`
      count did not move. This is the same on a Free account.
- [ ] Switch your plan in Firestore under `entitlements` between Free, Pro and Legend (or delete the document): the brief card stays and
      shows the same brief on each.
- [ ] Plans (Settings, Account, "Your plan"): the Pro card no longer lists "Daily Today brief".
- [ ] Turn on airplane mode, kill the app, and open it on a day when today's brief is not written yet, with a brief from an earlier
      day on the phone: the card is still there. It shows that earlier brief with "From" and its day (for example "From Sun, Oct 25") at the
      top, the line "Today's brief is not ready yet. This is the last one your Coach wrote." and a "Try again" button.
- [ ] Turn airplane mode off and tap "Try again": the button shows a spinner, then today's brief takes the place of the earlier one, and
      the day, the line and the button go away. Tapping "Try again" right after a failed try asks again at once; it does not wait.
- [ ] On a phone with no earlier brief (a new account, or after deleting and reinstalling the app), airplane mode on, first open of the
      day: the card says "Your Coach has not written today's brief yet. It is written from your sleep, recovery, training and what you
      have logged. Check your connection and try again." with a "Try again" button. It is never an empty space. Airplane mode off, "Try
      again": the brief shows.
- [ ] Opening Home again without tapping "Try again" does not try again within the half hour. The card stays as it was.
- [ ] With the topic check fixed (`firebase deploy --only functions:postLLM`), "Try again" on a card that says today's brief is not ready
      gives the brief. In `cd expo && firebase functions:log --only postLLM -n 30` there is no "declined a request outside fitness and
      health" line for it.
- [ ] Firebase console, Firestore, `aiUsage/<your id>_<today>`: set `insight` to 3 on a Free account (Pro 8, Legend 15) on a day when
      today's brief is not written yet, then open Home: the card still shows (the last brief, or the "not ready" card), with "Try again".
      Put the count back afterwards.
- [ ] If your readiness is low or your training load is high, the headline says to ease off. If both are good, a harder day is fine.
- [ ] On the first open on an iPhone that never opened the Health page, iOS may ask for Health access once (the brief reads the same
      sleep, heart rate and HRV as the Health page). It does not ask again.

## Coach memory (Settings, AI Coach)

Needs the `postLLM` function deployed first (`cd expo && firebase deploy --only functions:postLLM`), then `eas update`. An older
`postLLM` counts the notes request as a Coach message instead of an "insight". Any account works; Free is fine.

- [ ] Settings, AI Coach: a "What your Coach remembers" row under the calendar switch. It opens a screen that says what the notes are
      for, an empty list ("Nothing yet...") on a new account, a "Remember things from our chats" switch that is on, and a note that the
      list is saved to your account and sent to the AI with your messages.
- [ ] In the Coach, send two messages such as "I can only train 3 days a week" and "I train at home with dumbbells". Leave the Coach and
      open it again, wait a few seconds, then open the row: short notes like "Can train 3 days a week" and "Trains at home with
      dumbbells" are listed. (The Coach looks at new messages when it opens, not while you chat.)
- [ ] Firebase console, Firestore, `aiUsage`: that day's `insight` count went up by one for the update, and `coach` only by the messages you sent.
      Firestore, `users`, your id, `data`, `coachMemory`: the notes, `paused: false`, and two times.
- [ ] Ask the Coach for a plan for the week: it works within 3 days and uses the dumbbells, without listing the notes back at you.
- [ ] Tell the Coach something health related, such as a diagnosis or a medication, in two messages. It does not show up in the list.
- [ ] Remove one note with the x: it goes at once. Close the screen and open it again: still gone.
- [ ] Switch "Remember things from our chats" off, chat two messages about something new, open the Coach again: the list is unchanged and the
      screen says "Paused". The Coach does not act on the notes. Switch it on again: what you said while it was off is not added later.
- [ ] "Forget everything" asks first. After you confirm the list is empty. Open the Coach again: it stays empty (it does not re-learn from
      your old chats). After two new messages and another open, it starts a new list.
- [ ] With airplane mode on, remove a note: "Not saved", and the list shows what is really saved.
- [ ] The Today brief can use a note, for example it suggests a plan that fits "3 days a week". It does not repeat
      your notes back.
- [ ] Delete a test account (Settings, Danger Zone): `users/{its id}/data/coachMemory` is gone from Firestore with the rest.

## Coach speed and the topic limit (once, after the postLLM function is deployed)

Needs `cd expo && firebase deploy --only functions:postLLM`. The app itself does not change, so no update is needed for this one. Since this
deploy the topic check and the answer run side by side, so a normal reply should arrive a little sooner than before.

- [ ] Coach: ask a normal question such as "How many grams of protein should I eat?". The answer comes back, and about as fast as the
      answer alone takes (the topic check no longer adds its own wait on top).
- [ ] Ask "Which stocks should I buy this year?": you get the one fixed sentence ("I can only help with fitness, health, nutrition and
      using ZOWN HQ...") and nothing else, and it comes back quickly. Firebase console, Firestore, `aiUsage`: that day's `coach` count went up
      by one for it, as before.
- [ ] Profile, Help: the same two questions behave the same way.
- [ ] Nutrition, Scan: a meal photo is still read and the foods are listed.
- [ ] Home: the Today brief still shows.
- [ ] In your Codespace: `cd expo/functions && npm install && node safety/run.js` ends with `RESULT: PASSED` (docs/SAFETY_TESTS.md).

## Finishing a workout and Workout History (once, on the first update with the fix)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close
the app completely and open it twice. A workout you finished BEFORE this update and that only reached the phone (it never reached the
server) is not brought back by it; finish one new workout for these checks.

- [ ] Workouts: note "Total Workouts". Start any workout and finish it all the way. The Workout Complete screen shows THAT workout's
      time, calories and exercises (not an older one).
- [ ] Workouts: "Total Workouts" is now one more than before, never lower. (It used to fall to 20 or fewer after a finish.)
- [ ] Profile, then Workout History: the workout you just finished is the first card, with today's date and the time you finished.
      "Workouts" at the top is one more, and "Day Streak" counts today.
- [ ] Pull down on Workout History to refresh, or close the app completely and open it twice: the workout is still the first card, the
      cards are still newest first, and "Workouts" has not changed. (It used to move to the bottom after a refresh.)
- [ ] Week, Month and Year each list the workout, still newest first.
- [ ] Start a session from a program day (not from a workout card) and finish it. It shows in Workout History too, and after a refresh.
      Firebase console, Firestore, `workouts`: a document for it with your user id, `completed: true` and a `date`. It may have no
      `category` or `difficulty`; that is fine.
- [ ] Start a workout, do one exercise and choose Save and Exit. It is listed in Workout History, and its Firestore document says
      `completed: false`.
- [ ] If you have more than 20 workouts, none of the older ones drop out of Workout History or the totals when you finish a new one.
      (The app holds your newest 240; only once you have more than that does the oldest one make room.)
- [ ] Home, Workout History card, and the streak: they count the new workout the same way as the full Workout History does.

## Workouts tab: buttons first, My Workouts above Browse, This Week, the plan, program progress, exercise search (once, on the first update with them)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close
the app completely and open it twice.

- [ ] Workouts: "Quick Workout" and "Today's Session" are the first things under the title, above "Your Stats". Neither is at the bottom any more.
      Both still open their screens.
- [ ] The order down the page is: Your Stats, Recommended For You, Training Program, My Workouts, Browse Exercises.
- [ ] "This Week" is the week as it runs, Monday to now. On a Monday morning it is 0 until you finish something; on a Wednesday it counts Monday,
      Tuesday and today, not last Thursday.
- [ ] Recommended For You (a Pro feature): the plan shows three days and "Show all 7 days". Tap it: every day is listed, and it now says "Show fewer
      days". A day that has exercises has an arrow on the right; a rest day does not.
- [ ] Tap a training day: it opens as a workout with that day's exercises and Start, under the same name the row has. Go back and tap the same day
      again: it opens the same workout, and "My Workouts" has it once, not twice. (The day is saved to My Workouts when you first open it.)
      Tap a rest day: nothing happens.
- [ ] Training Program: the tile is the same size and shape as the My Workouts cards. Before you finish a program day it shows the name, "9 weeks • 3x/week"
      and the level, and nothing else.
- [ ] Open the program, start a day from Week 1 and finish it all the way. Back on Workouts the tile has a line "Week 1 of 9". Finish the other days
      of Week 1: it says "Week 2 of 9". A day you leave with Save and Exit does not move it. Firebase console, Firestore, `workouts`: the finished day has
      `programId`, `programWeek` and `programDay`; the one saved part-way has none. (Program days finished before this update are not counted: they were
      saved without the week. Progress starts from the update.)
- [ ] Browse Exercises: there is a search box and a row of choices (All and body parts). With nothing typed it shows the same first ten as before.
      Type part of an exercise's name: the row shows the matches. Clear the box (the x) and the ten come back.
- [ ] Tap a body part (Chest, say): the row shows that body part only. Tap it again, or All, to go back. A body part and a search work together.
- [ ] Open an exercise from the row, go back: a "Recent" choice has appeared. Open two more, then Recent: they are listed newest first. Close the app
      completely and open it twice: Recent is still there. Log out and in as someone else (or the same account): Recent is gone until you open one.
- [ ] Type something that does not exist ("zzzz"): "Searching more exercises..." for a few seconds, then "No exercises match. Try another word, or View All."
      It stops by itself. (The phone searches the exercises it has loaded, and fetches up to five more pages of them while a search finds too few;
      View All lists the whole library.)

## Food star ratings and the Nutrition, Search Food and Body Scan layouts (once, on the first update with them)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close
the app completely and open it twice. Foods you logged BEFORE this update keep the stars they were logged with (a food logged from the
search shows 3 stars, a scanned one none); log them again to get the new ones.

- [ ] Nutrition, add a food to a meal, Scan a barcode (a packaged meal, for example a ready-meal chicken tikka masala). On "Add to
      Log" the page shows stars under the calories. Log it: the meal on the Nutrition tab shows stars too (it had none before).
- [ ] That page lists Fiber, Sugar and Sodium when the product lists them. If the product leaves out a figure the rating needs, a grey
      line under the stars says "Some nutrition figures are not listed for this food, so its rating is limited."
- [ ] Search Food, type "chicken". The list no longer shows the same 3 stars on every row: rows whose rating would only be held back by
      missing figures show no stars at all.
- [ ] From a meal (Nutrition, "+" on Lunch), search "chicken breast", tap it. A moment's wait (a spinner over the list), then it is in
      the meal. Open it from the meal: stars that now differ from food to food (plain chicken breast high, fried wings or chicken fat
      low), no longer all 3. If plain chicken breast still shows exactly 3 stars with the grey "limited" line, the Calorie API's own record
      for that food has no sodium or saturated fat; that is the data, not the app.
- [ ] With airplane mode on, tap a food in a search list that was already on screen: it is still logged (it falls back to what the
      search listed) within about 4 seconds, and the list is usable again afterwards.
- [ ] Search Food: scroll to the bottom of a long list. The last food stops clear above the bottom bar (it used to sit behind it).
      Same with an empty search box and a long Recent Foods list.
- [ ] Open a food you logged (tap it in a meal). Scroll to the bottom: "Servings" and its plus and minus buttons stop clear above
      "Update Serving" and "Remove from Log"; nothing is hidden behind the buttons. Do the same with large text turned on (Settings,
      Display, Text Size).
- [ ] Open a food from search to add it: the "Meal" buttons stop clear above "Add to Log".
- [ ] Body Scan, the camera screen: the progress ring (top right) and the grey diagnostics box no longer overlap; the ring is above the box.
- [ ] Body Scan: the caption at the bottom ("Hold still, facing forward") is white on its dark box and fully inside it. After a turn has
      stalled for about 15 seconds, "Trouble detecting your turn? Tap to continue" shows ABOVE the caption, not on it.
      (The "Missing or insufficient permissions." line under the camera, if you still see it, is a separate matter.)

## Half-star food ratings and the EXP a logged food earns (once, after the function is deployed, then the update)

Order matters: `cd expo && firebase deploy --only functions:onXpClaim` FIRST (it learns the new meal amounts), then, once CI is green,
`eas update --branch main --environment production`, and close the app completely and open it twice. Foods you logged BEFORE this update
keep the whole stars they were logged with; log them again to get the new ones.

- [ ] Nutrition, Search Food, add "broccoli" or "lentils" to a meal. On the food's page the stars can now end in a half star (a grey star
      with its left half amber). Vegetables and pulses show 5 or 4.5; an apple 4.5; plain chicken breast and fish around 4 (they carry some
      sodium and saturated fat). The exact stars depend on the record the Calorie API has for the food.
- [ ] Foods are no longer all 3 stars: the app now reads the sodium and saturated fat out of a food's own record (it used to look for them
      under the wrong field name, found nothing, and held every food to 3 or 4 stars). Open a food from the search, for example an apple,
      broccoli or cheddar cheese: the page shows its own stars (cheddar 1, an apple 4.5) and does NOT show the grey note "Some nutrition
      figures are not listed for this food, so its rating is limited". A figure a record does not list is worked out when the food's own
      numbers settle it: an oil or pure fat (98 g or more of fat in 100 g) has no sodium, a food with no fat has no saturated fat, and a food
      with no carbohydrate has no sugar. Open "olive oil": it shows 1 star, a Sodium row of 0 mg and no note (the rating is a low one because
      an oil is nearly all energy and 14% saturated fat, not because anything is missing). A food whose record lists no sodium and is not a
      pure fat (a cut of meat, say) still shows the note, because its sodium cannot be told from its other figures. So does an oil whose
      record lists no saturated fat.
- [ ] Log "chicken breast" (about 4 stars). The EXP log reads "Logged Chicken Breast (4-star)" and earns 44 XP at level 1 (a higher level
      multiplies it, as it always has). A 5-star food still earns 55, a 4.5-star 50, a 3-star 33.
- [ ] Log a sweet or a processed meat (a candy bar, bacon): half a star or one star, and 6 or 11 XP, no longer 33 like a 3-star food.
      A cheese pizza is around 1.5 stars and 17 XP (the exact stars depend on the record the Calorie API has for it).
- [ ] The meal on the Nutrition tab shows the average of its foods to the nearest half star, and each food in it shows its own stars,
      halves included. A food with no rating shows none and does not pull the meal's average down.
- [ ] The logged food page (tap a food in a meal) shows the same stars it was logged with.
- [ ] Firebase console, Firestore, `users/<you>/xpClaims`: a claim for a meal has a `baseExp` from 6, 11, 17, 22, 28, 33, 39, 44, 50, 55, and
      your XP total goes up by it. If the XP does not go up for a half-star food and the claim is turned down, the function was not deployed
      before the update: deploy it and log the food again.
- [ ] Scan a barcode of a packaged food and log it: its stars (halves too) and EXP follow the same rule.

## Figures a food's record leaves out, filled in from USDA FoodData Central (once: set the key, deploy the function, then the update)

Order matters: `cd expo && firebase functions:secrets:set USDA_API_KEY` (paste your free key from fdc.nal.usda.gov/api-key-signup when it asks;
nothing is shown as you paste), then `firebase deploy --only functions:searchUsdaFoods`, then, once CI is green,
`eas update --branch main --environment production`, and close the app completely and open it twice. If the update goes out before the
function, nothing breaks: the lookup fails quickly and foods look as they did.

The app asks the function for USDA's generic foods with the same name when a food's own record leaves out its sodium, its saturated fat, or
its fibre (the last only for a food with 3 g or more of carbohydrate per 100 g, since less cannot hold the 3 g that earn a point). It
uses a figure only when at least 3 USDA foods agree with the record's calories and macros and every one of them puts the figure in the same
place on the rating's steps; then it uses their middle value. Otherwise the food is left exactly as it was. A probe found this closes
orange juice's sodium and tofu's saturated fat, and correctly leaves spaghetti (the only match was a spinach pasta), peanut butter's fibre
(5 to 8 g is different ratings), brown rice and banana alone.

- [ ] Search "orange juice" and open the plain one. The page no longer shows the grey note "Some nutrition figures are not listed for this
      food, so its rating is limited", the More nutrients card has a Sodium row that starts with "≈" (a few mg), and a line under the card
      says "≈ is worked out from similar foods in USDA FoodData Central, not measured for this food." Fibre and sugar rows, which the record
      lists, have no "≈".
- [ ] Search "tofu" and log it from the list: the logged food keeps its rating without the limited note.
- [ ] Open "spaghetti" or "brown rice": they still show the limited note (nothing safe to fill in), and no row has a "≈".
- [ ] Open "olive oil" or "chicken breast": no "≈" anywhere (nothing missing, or the food's own numbers settled it).
- [ ] Turn on airplane mode, open a food you have not opened this session whose record leaves out a figure: the page still opens, within a few seconds,
      with the limited note as before.
- [ ] Firebase console, Functions, `searchUsdaFoods`: calls appear when you open foods. A food opened again in the same session does not call it again.

## Lifetime totals, unlocks, Battle Pass claims and duel results (once, after the functions are deployed, then the update, then the rules)

The server now counts your lifetime workout totals, decides every achievement, badge and Battle Pass claim, and settles duels that run
to a date. The phone only shows what the server wrote. The order matters. The three documents the phone used to write
(`data/achievements`, `data/badges`, `data/battlePass`) become read-only for it when the rules go out, and an older copy of the app would
still try to write them, so the rules go last:

1. `firebase deploy --only functions:onWorkoutComplete,functions:onXpClaim,functions:syncMyProgress,functions:claimBattlePassTier,functions:settleDuels`
2. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it twice.
3. `firebase deploy --only firestore:rules`

`settleDuels` is the first scheduled function. The first deploy may ask to turn on the Cloud Scheduler API for the project (say yes);
it needs the Blaze plan, which the project already has for the other functions.

- [ ] Firebase console, Functions: `onWorkoutComplete`, `onXpClaim`, `syncMyProgress`, `claimBattlePassTier` and `settleDuels` are
      listed. `settleDuels` shows a schedule of every 60 minutes. Google Cloud console, Cloud Scheduler: a job for `settleDuels`.
- [ ] After opening the app twice, Firestore, `users`, your id, `stats`, `totals`: a document with `v` 2, `totalWorkouts`,
      `finishedWorkouts`, `totalSeconds`, `totalCalories`, `bestCalories` and `updatedAt`.
- [ ] Workouts: "Total Workouts" matches `totalWorkouts` in that document. If you have saved more than 240 workouts it shows more than
      240 (it used to stop there). Profile, Workout History: "Workouts", "Calories" and "Time" at the top show the same lifetime figures,
      and so does the "All logged" page of the Workout History card on Home. The Last 7 days and This month pages are unchanged.
- [ ] Finish a workout all the way. Within a few seconds "Total Workouts" is one more and `totals` has changed, without leaving the app.
- [ ] Firestore, `users`, your id, `data`, `achievements` and `badges`: each has an `unlocked` map with a time for what you have earned
      (for example `first-workout`, and `badge-1` once you have a finished workout). Battle Pass, Achievements shows the same ones as
      unlocked, and Profile, Badges shows the same badges.
- [ ] Finish a workout that earns something new (your first, or your tenth finished workout). The achievement appears within a few
      seconds without restarting the app. It was written by a function, not by the phone.
- [ ] Battle Pass: the tier at your level shows CLAIM. Tap it: the button dims for a moment, then the tier shows CLAIMED, and
      `data/battlePass` has `claimedTiers` with that tier in it. Close the app completely and open it twice: it is still CLAIMED.
- [ ] Battle Pass with airplane mode on: tap CLAIM. "Could Not Claim" shows and the tier is not marked CLAIMED. Turn airplane mode
      off and tap again: it claims.
- [ ] If CLAIM ever says "Not Yet" for a tier you can see you have reached, your XP claim has not reached the server yet (the phone shows
      the level a little ahead). Wait a minute and tap again.
- [ ] Airplane mode on, then open Battle Pass, Achievements and Workouts: what you had stays on screen; nothing falls back to zero.
- [ ] Sign out, then sign in as a different person: Total Workouts, achievements, badges and claimed tiers are that person's, not the
      first person's.
- [ ] Duels: make a "most by deadline" duel with a friend that ends soon (the earliest date the screen allows), and finish a workout each.
      As soon as the date passes, the card says "Final result soon". Within the hour (or at once, with Force run on the `settleDuels`
      job in Cloud Scheduler) it says "You won!", "You lost" or "Draw", and Firestore, `duels`, that duel has `status` completed,
      `winnerId`, `tied` and `settledBy` "deadline". A workout finished after the date does not change the score.
- [ ] A "first to target" duel still ends the moment someone reaches the target, as before.

Things that are the same as before, on purpose: Weight Warrior, Nutrition Ninja, Social Butterfly and Early Bird have never unlocked
(the app never measured weight lost, days of nutrition logged, social interactions or morning workouts) and still do not. The
workout-count achievements count finished workouts only, while "Total Workouts" counts every saved workout. The server takes your own
workout and hike records as they are; it cannot know whether a workout really happened.

## Training state in AI workout plans and the Coach (once, after the function is deployed, then the update)

The AI workout plan and the Coach are now told how you are training right now: the workouts in the last 14 days, which muscles those
(and your runs and hikes) worked in the last 14 days and how many times each, how recovered each muscle that is still recovering is
(the same numbers the Health page's muscle map and the Home Muscles card use), the best set and estimated one-rep max of each main lift, today's readiness and the
training load. If you have reported injuries, both are told they come before all of those figures. The plan function checks and cuts
down what the phone sends, so deploy it first:

1. `firebase deploy --only functions:generateWorkoutPlan`
2. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it once.

These are the app's own figures from common training guidance and your own logs. They are not clinically validated, and the muscle
recovery numbers come from a simple model: 100 is fully recovered, lower is more tired, and a muscle not listed has no logged work still
being recovered from. Injuries are not matched to muscles by
the app: the AI is told your reported injuries override the muscle figures and works out the rest.

- [ ] On Pro or Legend, Workouts, Get recommendation (or Quick Workout, generate). A plan comes back as before. On Free, you are still
      taken to the plans.
- [ ] Firestore, `aiRecommendations`, the newest document with `type` workout_plan: the `prompt` field contains "Their training right
      now, from their own logs and worked out on their phone", followed by the sentences below. Each should match the app:
      "Workouts logged in the last 14 days" is the number of workouts dated in the last 14 days in Workout History (count them in the
      "All logged" list); "Muscles worked in the last 14 days" lists the muscles with how many workouts, runs or hikes worked each (pick
      one muscle and count its sessions); the names in "Estimated muscle recovery right now" are the coloured ones on the Health page's
      muscle map, the least recovered (hottest) first; each lift in "Main lifts" has the same best set and estimated one-rep max the
      Coach quotes; "Readiness today" is the score on the Health page (it is missing when that page shows none); "Training
      load" is the ratio on the Health page.
- [ ] The "Main lifts" sentence names the unit your weights are in ("weights are in kg; do not convert them" if Settings, Weight Units is
      Metric, "in lb" if it is Imperial) and the weights in it are in that unit (see "Weight units" below for the full check).
- [ ] Injuries: with an injury ticked under Injuries in Edit Profile, the same `prompt` also contains "Injuries / areas to
      protect" and, after the training sentences, "The injuries and areas to protect listed above come before all of this". Generate a
      plan with the injured area's muscles showing as recovered: no exercise in the plan loads that area. With no injury reported,
      the "come before all of this" sentence is not in the prompt.
- [ ] An account with nothing logged (or a new test account): the prompt has no "Their training right now" part at all, and the plan
      still comes back.
- [ ] Coach: ask "How many workouts did I do in the last two weeks?" It gives the number from Workout History. Ask "Which muscles have
      I worked the most lately?" It names the same ones as "Muscles worked in the last 14 days" above, and can say which are still recovering.
      With an injury reported, ask "What should I train tomorrow?" It does not point you at the injured area, and it does not give
      advice on the injury beyond suggesting you see a professional. Ask "How ready am I to train today?" It gives the score
      from the Health page and says it is a guide, or says it has no readiness reading when the Health page shows none.
- [ ] The Today brief on Home is unchanged by this update.

## Muscle recovery (once, after the function is deployed, then the update)

How tired a muscle is now comes from the sets you did, not from calories. Each hard set counts 1, a moderate set 0.6, an easy set 0.3 (the
Easy / Moderate / Hard buttons). A muscle the exercise mainly works gets the full count and the helper muscles half (the bench press tires the
chest, and the shoulders and triceps at half). Twelve effective sets in one session is "fully tired" for that muscle. A light session clears in
about 48 to 72 hours and a very hard one in up to 7 days; small muscles clear faster than big ones, and good sleep or heart-rate variability
speeds it up while poor sleep slows it. A run or hike counts 1 set per 20 minutes, spread over the legs. These numbers are starting values from
common training guidance, not measurements: they will be adjusted as you use them. The Health heatmap, the Home Muscles card, the AI plan and the
Coach all read the same figure ("fatigue" is 100 minus recovery).

From this update, a finished workout also saves what you did on each exercise: whether you finished it and the sets you logged. Workouts saved
before this update are read from their planned sets, counted as moderate.

Deploy the function first, then the update:

1. `firebase deploy --only functions:generateWorkoutPlan`
2. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it twice.

- [ ] Do a short lift: five hard sets of one exercise (say the bench press), finish the workout. Go to Home: Muscles lists the chest first, then
      the shoulders and triceps, with "Still recovering" under them. Open the Health page: the muscle map has the same muscles hot, chest most.
- [ ] Do the same exercise but tap only Easy on the sets. The same muscles show, but cooler than after the hard sets.
- [ ] Start a workout from a program day (not a generated plan), finish one exercise, leave the others, and Save and Exit. Only the finished
      exercise's muscles show; the ones you skipped do not.
- [ ] Firestore, `workouts`, the newest document: each item in `exercises` has `done` (true or false) and `performed` (a list of `weight`,
      `reps` and `rpe`, one per logged set).
- [ ] Come back the next day: the same muscles are cooler than the day before. After the five hard sets the shoulders and triceps are gone
      from the list after about two days and the chest after about four. A very hard session (a dozen or more hard sets for one muscle) is
      still on the list after three days.
- [ ] Do a run or a hike of an hour or more: the quads, glutes and hamstrings show (the legs, for both). A run with no time recorded shows
      nothing.
- [ ] Firestore, `aiRecommendations`, the newest `workout_plan`: the `prompt` contains "Estimated muscle recovery right now (100 is fully
      recovered" followed by the least recovered muscles first. They are the hottest muscles on the Health map. The old "Muscle load still being
      carried" sentence is gone. With nothing recovering it says "No muscle is still recovering".
- [ ] Coach: ask "What should I train tomorrow?" It favours muscles that are not on the Home list, and says if everything is recovered.
- [ ] An old phone that has not updated yet still gets a plan (it just does not send the muscle figures until it updates).

## Load rules (once, on the first update with them)

The "Today's target" card on the workout screen now follows rules instead of one fixed 8-12 reps and +5 lb. Starting values from common
training guidance, not measurements; they will be adjusted as you use them (all of them are in one table, `LOAD_RULES` in `lib/loadRules.js`).

- The rep range comes from your goal: Build Muscle 6-8 reps on a heavy day and 10-15 on a light one, anything else 8-10 and 12-15. Exercises
  that are not a barbell or dumbbell compound lift (curls, machines, cables, lunges) use one range: 8-12 for Build Muscle, 12-15 otherwise.
- Squats, deadlifts, presses and rows alternate a heavy day and a light day, counting your sessions of that exercise.
- The weight is set from your estimated 1-rep max when there is nothing earlier of the same kind to build on (the first heavy day, or after
  you did the exercise at very different reps), leaving 3 reps in the tank for a beginner, 2 for intermediate, 1 for advanced. Otherwise
  the reps climb, and when every set reaches the top the weight goes up 2.5% (upper body) or 5% (lower body), in whole 5 lb jumps, never
  more than 10%. A set rated Hard, low readiness today, or more than three weeks away keeps the weight where it was.
- A deload (about 10% lighter, about half the sets) comes after 8 weeks of steady training for a beginner, 6 for intermediate, 4 for advanced;
  sooner after two sessions in a row with most sets below the bottom of the range, and after three low-readiness days in a week.
- Push-ups, pull-ups and the other exercises on a ladder (Step 2's list) show reps only. When every set reaches the top of the range
  (20 for general fitness) the card names the next harder version. Planks and other holds show no target.
- A weight far above what you have lifted lately (more than 1.5 times) is treated as a typing slip: it is logged, but it is not celebrated as
  a record and does not move the next target.
- The three buttons still say Easy / OK / Hard and are saved the same way; a line above the sets says what they mean in reps left
  (Easy = 3+ left, OK = 1-2 left, Hard = 0-1 left). (That line, and the day / rep range / reason lines under the target, were later moved to
  Help & FAQ: see "The workout in rounds" at the end of this file.)

Weights are in the unit chosen in Settings, Weight Units (pounds if it is Imperial, kilograms if it is Metric); see "Weight units" below.

- [ ] Open a workout with a lift you have logged before (Bench Press, Squat or Deadlift). The card shows "Today's target: <weight> lb x <reps> reps"
      (since the rounds update it is that one line: the second line with the kind of day, the rep range and "stop with about 2 reps left", the
      third line saying why, and the "Rate each set by the reps you had left" line are in Help & FAQ now, not on the workout screen). The buttons
      still say Easy, OK and Hard and still log a set when tapped (Firestore, `loggedSets`: `rpe` is `easy`, `moderate` or `hard`).
- [ ] Do the same lift in your next workout: the card says the other kind of day (heavy, then light), with the other rep range.
- [ ] A curl, a lat pulldown or a lunge: the target is a weight and reps (the FAQ's "What does Today's target mean?" says how it is worked out).
- [ ] Log every set of a lift at the top of its range (8 reps for a Build Muscle heavy day) and press OK. The next time that kind of day comes
      round, the weight is 5 lb higher and the reps are back at the bottom of the range. Press Hard on any set instead: the weight stays.
- [ ] A push-up or pull-up: the card shows "Today's target: <n> reps" with the range and no weight. Log every set at the top of the range:
      the next card says "ready for a harder version" and names it.
- [ ] A plank: no target card.
- [ ] A new lift with no history: no target card, as before. After one workout with it the card appears.
- [ ] On a lift you have done at least three times, log one set with an impossible weight (say 1000 lb) and press OK. No record celebration
      appears. The next target is built on your earlier sessions, not on the 1000.

## Weight units: kilograms or pounds (once, after the function is deployed, then the update)

The workout screen, Today's Session, the Coach's lift text and the AI plan prompt now follow Settings, Weight Units. Every weight you have
saved stays in pounds (the logged sets, your history and your records are not changed); the setting only decides which unit is typed and
shown. In kilograms a weight you type is turned into pounds before it is saved, and a saved weight is turned into kilograms to show it
(factor 2.20462, the same one the Progress screen uses for body weight). Kilogram targets are rounded to the nearest half kilogram, so they can be loaded.
Other screens that print a lift in pounds (the workout summary, volume totals, strength standards and similar) are not part of this change and still show pounds.

Deploy the function first (the plan prompt names the unit), then the update:

1. `firebase deploy --only functions:generateWorkoutPlan`
2. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it once.

If you typed weights in kilograms into the pounds box before this update, those saved sets are read as pounds. Nothing here can tell them apart.

- [ ] Settings, Weight Units: Imperial. Open a workout with a lift you have logged. The target card says "lb", the weight box says "lb", and a
      logged set reads "Set 1: 135 lb x 8 reps", as before.
- [ ] Settings, Weight Units: Metric. The same workout: the target card is in kg ("Today's target: 60 kg x 8 reps"), a whole or half kilogram,
      and about 45% of the pound figure; the weight box says "kg".
- [ ] In Metric, log a set of 60 kg x 8. The row reads "Set 1: 60 kg x 8 reps". Firestore, `loggedSets`, the new set: `weight` is
      132.28 (pounds). Switch Settings back to Imperial: the same set reads "132.3 lb".
- [ ] In Metric, finish a lift with a new best. The record message and the estimated 1-rep max are in kg.
- [ ] Metric: Today's Session. Every "Start at" weight is in kg, whole or half kilograms, and matches the target card when you open that lift.
- [ ] Metric: Coach, ask "What are my best lifts?" The weights it quotes are in kg and match the same lift's best set in pounds divided by 2.2. Imperial: in lb.
- [ ] Metric: Firestore, `aiRecommendations`, the newest `workout_plan` document, `prompt`: "Main lifts (weights are in kg; do not convert them)". Imperial: "weights are in lb".

## Today's Session (once, on the first update with it)

Workouts has a new "Today's Session" button under Quick Workout. It picks the day's exercises on the phone, with no AI and nothing to pay (a moment later the AI may reword the name and the reasons; see the checks at the end of this section): it
scores the exercise library on how rested each muscle is, how many sets each muscle has had this week against a weekly aim (10 for a beginner,
14 intermediate, 18 advanced; a muscle's weekly limit is 10% over last week's sets, but never under 10 or over 20), your goal, your equipment and your injuries, then
fills the time you choose. Starting values from common training guidance, not measurements; every number is in one table, `SESSION_RULES` in
`lib/sessionPicker.js`, and the injury list is `lib/injuryRules.js`. The injury list is conservative and has not been reviewed by a professional.

Needs some logged workouts to show anything interesting; a person with none gets a fresh full-body session.

- [ ] Workouts, under Quick Workout: a lighter grey button "Today's Session". Tap it: a screen with Time chips (15, 30, 45, 60 min) and
      Equipment chips (Full gym, Dumbbells and a bench, No equipment). The time chip that matches your profile's preferred length is selected
      (30 min when it is none of those). "Choosing your exercises..." shows for a moment, then a session.
- [ ] The session has a name ("Chest and Lats", "Full Body"), a line such as "4 exercises · 12 sets · about 28 min", and a card per exercise: the
      name, "3 x 10-15 reps" (a plank or wall sit: "3 x 30s hold"), and a small grey line saying why, for example "Chest: about 92% recovered,
      6 sets short of this week's 14-set aim." or "Glutes: fully rested, no sets logged this week (aim 14)."
- [ ] Heavy compound lifts come first, then the smaller ones. No burpees, jumps or other cardio moves.
- [ ] A lift you have logged before shows "Start at <weight> lb x <reps> reps" and a line with the kind of day and the rep range, the same
      numbers the target card shows when you open that lift. A lift you never logged shows no weight.
- [ ] Do a hard legs day (or a long run or hike) and open Today's Session the next day: no pick has a leg muscle as its first-named muscle
      (the reason line starts with the muscle the exercise is picked for), and the upper body is trained.
- [ ] Tap a longer time: more exercises and sets, never more than 8 exercises. Tap 15 min: one or two exercises. The "about N min" is never
      more than the chip.
- [ ] Tap "No equipment": every exercise is bodyweight (wall push-up or push-up, squats, lunges, bridges, planks); nothing needs a bar,
      dumbbells or a bench. Tap "Dumbbells and a bench": nothing needs a barbell, cable or machine. There is no pulling exercise without
      equipment (no pull-up bar is assumed); that is expected.
- [ ] Add an injury in Edit Profile (say Shoulder) and open the screen again: a note under the cards, "Left out because of the injuries you
      reported: Shoulder...", and no press, row, pull-up, pulldown, raise or plank among the picks. Remove it again afterwards.
- [ ] If every muscle is still tired (log very hard sets for the whole body and open it straight away), the screen shows a message about a
      rest day instead of a session and no Start Workout button. If you have already had your sets for the week, it says every muscle has
      reached this week's limit.
- [ ] "Start Workout" saves the session and opens it as a workout (Firestore, `users/<your uid>/workoutTemplates`, as Quick Workout saves its workouts: `source` is `engine_session`). On that screen the
      usual Start button, the target card and the Easy / OK / Hard buttons work as for any workout. The name is the session name and the
      exercises, sets and reps are the ones you saw.
- [ ] After you finish it and open Today's Session again, the picks have moved on to the muscles that are rested and short of their weekly
      aim, and the "sets short" figures in the reason lines are smaller for the muscles you just trained.
- [ ] The grey line at the bottom says the session is built on common strength-training guidelines and is not clinically validated or medical
      advice.
- [ ] The workout screen for a bodyweight lift that reached the top of its range (the "ready for a harder version" hint) still shows the hint;
      Today's Session keeps offering the version you last logged until you do the harder one.

### The AI's words on the session (Step 6)

After the session settles (about a second), the AI is asked to put words on it: a name for the session and a plain reason for each pick,
using only the numbers the engine used, and a line about an injury area that was left out or a muscle that is still tired. Its answer is
checked against the engine's own session before you see it. A name, reason or line that fails any check is dropped and the engine's own
words stay. The exercises, sets, reps and weights are never the AI's. Only the training state goes to the AI: the goal, level, time,
equipment, unit, the injury areas left out, up to three tired muscles, and each pick's sets, reps, rest, weight and recovery figures. No name,
email, history or one-rep max. It uses one of the day's "insight" requests (3 a day on Free, 8 on Pro, 15 on Legend), the same allowance as
the Health comment and the Coach's notes, and it works on every plan. When the allowance is used up, or the AI fails, the session just stays in the engine's words.

- [ ] Open Today's Session. The session appears at once in the engine's words ("Chest: about 92% recovered, 6 sets short of this week's
      14-set aim."). About a second later the name and the reasons change to plainer sentences and a small grey line under the title says the
      name and reasons are worded by AI and that the exercises, sets, reps and weights are the engine's.
- [ ] Every number in an AI reason is one of that exercise's own: its sets, reps, rest, weight, how recovered the muscle is, the sets done this
      week, the sets short, the weekly aim. None is a number you cannot find in the card or its reason line before the swap.
- [ ] The exercises, their order, the sets and reps, and the "Start at" weights did not change when the words swapped in.
- [ ] Tap through 15, 30, 45 and 60 quickly: nothing is asked while you tap; a second after you stop, the last session gets its words. Go back to
      one you already had: its words show at once.
- [ ] Metric: the AI's weights are in kg. Imperial: in lb. It never mentions the other unit.
- [ ] With a shoulder (or another) injury reported: a line under the cards from the AI mentions the left-out area, next to the engine's own
      "Left out because of the injuries you reported" line, which is unchanged. With no injury and no tired muscle there is no AI line.
- [ ] Start Workout while the AI's name is showing: the saved workout is called by that name, with the same exercises.
- [ ] Airplane mode, then open Today's Session: the session shows in the engine's words and stays that way, with no error and no caption.
- [ ] No claims: no reason says the session is safe, proven, optimal, guaranteed, medical advice, or that it treats or prevents anything. (Any that did would have been dropped.)
- [ ] Firestore, `aiUsage/<uid>_<day>`: `insight` goes up by 1 for each session that was worded, and not at all for a session shown again from memory.
- [ ] Workouts, Get recommendation, and Quick Workout, Generate (the AI plans) work exactly as before.

### More, Less, Swap and Exclude, and what is counted (Step 7)

Each exercise card has four small buttons. They are how you tell the engine what it got right and wrong. Starting values, not measurements: nobody
has checked that these are the right sizes; they are all in one table, `FEEDBACK_RULES` in `lib/trainingFeedback.js`. More multiplies that exercise's score by
1.3 and Less by 0.7 (the same button again clears it). Each swap away from an exercise, and each time it was skipped, multiplies it by 0.9 for 28
days (never below half, all together). Exclude takes it out until you restore it. A score only changes the order among exercises that are
already allowed and ready: nothing here lets through an exercise the equipment, your level, your injuries or the recovery rules left out, lifts a
weekly set limit, or changes a weight or a rep.

- **More and Less** count at once and change what is picked the next time the session is built (change the time or the equipment, or open the
  screen again). The session on the screen is not reshuffled under you.
- **Swap** works before you start only. It opens up to three other exercises for the same muscle, each with its reason; tapping one puts it in
  the place of that exercise and nothing else in the session changes. It gets its own "Start at" weight from your history. Once you have swapped
  or excluded something the AI no longer words that session (its words were written for the session as it was picked).
- **Exclude** asks first. The exercise is never picked again until you restore it from "Show excluded exercises" at the bottom of the screen. A
  bodyweight progression (push-ups from wall to single-arm, planks, pull-ups and so on) is excluded whole, with its easier and harder versions,
  because otherwise the engine would hand you the next rung down. The exercise's place is taken by the first alternative that fits, or the
  place is dropped when none does.

What is counted (flat counters kept on the phone and in your cloud copy, `users/<your uid>/data/trainingFeedback`; they hold whole numbers and
the day counting began, nothing about what you lifted):

- how often a prescribed weight and reps were completed: each set logged on a lift that had a target counts as a set with a target, and as a hit when
  the weight (in the unit on screen) and the reps reached it; a bodyweight move is judged on its reps alone;
- how often a workout is cut short, and how often an exercise is swapped or skipped, for workouts started from Today's Session. Cut short means
  Save and exit part way. A workout saved part way and finished later counts at both endings.

Not counted here: how many people are still training after four weeks. That needs more than one person, so it is read from the workouts that are
already saved (their dates), not from these counters. Nothing is added up across people yet: each person's counters are their own document.
A skip is an exercise marked done with no set logged, other than a timed hold (a plank is done without logging a set). An exercise you did but did not log
counts as a skip; that is a known limit of the definition.

- [ ] Open Today's Session. Every card has More, Less, Swap and Exclude, and a line above the cards says what they do.
- [ ] Tap More on one card: it turns black. Tap Less on it: Less is black and More is not. Tap Less again: neither is. The session does not change.
      Firestore, `users/<your uid>/data/trainingFeedback`, about three seconds later: `feedback.votes` has that exercise (nothing when both are clear).
- [ ] Tap Less on the first exercise, then change the time chip and back: it is usually replaced by another exercise for the same muscle (Less only
      lowers its score by 30%, so a clear favourite can stay; that is expected). Tap Less again to clear it and change the chip: it is back.
- [ ] Tap Swap on a card: up to three other exercises for the same muscle appear, each with its reason line. Tap one: it replaces that card, the
      other cards are exactly as they were, the title and the totals update, and the AI caption (if it was showing) goes. The swapped-in lift shows a "Start at"
      weight if you have logged it before. Tap Swap again on a card with nothing else that fits: a line says no other exercise fits right now.
- [ ] Swap, then Start Workout: the saved workout (and the workout screen) has the swapped-in exercise, not the one you swapped away.
- [ ] Tap Exclude on a card, then Cancel: nothing changes. Tap Exclude, then Exclude: the card is replaced (or removed if nothing fits) and
      "Show excluded exercises (1)" appears at the bottom. Open it: the exercise is there with a Restore button. Close the app, open it again: it is still
      excluded and still not picked, whatever the time and equipment. Tap Restore: it is gone from the list and can be picked again the next time the session is built.
- [ ] Exclude a push-up, a plank or another bodyweight lift on "No equipment": the list says "<name> and its easier and harder versions", and no
      easier or harder version of it is offered or picked.
- [ ] Exclude the only exercise on a short session: another that fits takes its place; if none does, the session is built again (with other exercises,
      or a message when nothing fits). The excluded list is still there to restore from.
- [ ] Start a workout from Today's Session, log a few sets, and finish it. Firestore, the same document, `measures`: `sessionsStarted` is up by 1,
      `exercisesOffered` is the number of exercises you started with, `sessionsFinished` is up by 1, `setsWithTarget` is up by the sets you logged on lifts that had a
      target, and `setsHitTarget` by those that reached it. Do it again and Save and exit part way: `sessionsCutShort` goes up by 1.
- [ ] Mark an exercise done without logging a set (tap through it): `exercisesSkipped` goes up by 1 when the workout ends, and `feedback.skips` has that exercise with
      today's time. Do the same on a plank: nothing is counted.
- [ ] Save and exit part way, then continue and finish: the exercises you did the first time are not counted as skipped the second time.
- [ ] Switch accounts on the same phone: the second account starts with none of the first's feedback, and nothing of the first's is written to the second's document.
- [ ] A workout that was not built by Today's Session (Quick Workout, a program day, an AI plan) adds nothing to `sessionsFinished`, `sessionsCutShort` or
      `exercisesSkipped`; its sets that have a target do count towards `setsWithTarget`.
- [ ] Airplane mode: everything above works, and the cloud copy catches up when you are back online and open Today's Session or a workout.
- [ ] Today's Session, Quick Workout, the AI plans, the workout screen's target card and the Easy / OK / Hard buttons work exactly as before.

## After changing a key or a Cloud Function

One of each. A message like "request failed", or nothing at all, means that key or function is not working.

- [ ] Exercise search, and a muscle picture (RapidAPI key).
- [ ] Nearby trails (TrailAPI key).
- [ ] Nearby places and a place photo (Google Places key).
- [ ] Spotify playlists (the `getSpotifyAppToken` function): in a workout, open the music search (`app/music-search.jsx`) and look for
      a playlist. Results load. If the other searches work and this one shows nothing, this function is the cause.
- [ ] Browse recipes (Spoonacular key).
- [ ] Search a food in Nutrition (Calorie API key).

## Analytics (once, on the first build made after analytics was added)

Needs a new native build, not only `eas update`. An older build ignores the new code and sends nothing. Use a real device with
that build, signed in. Open the Realtime report: in the Firebase console, Analytics, Realtime, or in the linked Google Analytics
property, Reports, then Realtime. Event names show within a minute or two. The Events table can take a day to fill in, and the
values on an event (the workout name, the coach's `feature_type`) only show in reports once they are registered as custom
definitions in Google Analytics. Realtime lists the event names.

- [ ] Open the app. `first_open` and `session_start` show up. They come from Firebase itself, so if these are missing, the
      build or the Firebase config is the cause, not the app's own events.
- [ ] Start a workout (the screen where the exercises begin). `workout_started` shows up.
- [ ] Finish it all the way. `workout_completed` shows up. Start another, save and leave early: no `workout_completed`.
- [ ] Send the Coach a message. `ai_coach_used` shows up.
- [ ] Connect Spotify (Settings). `spotify_connected` shows up.

## Links into the app (once, after the update that removed the admin links)

- [ ] On the phone, open `zownhq://admin?cmd=logout` from Safari's address bar, and let it open the app. You are still signed
      in. Before this update, that link signed you out.

## Trail paths: a path that is not saved, one-point routes and odd ids (once: deploy the two functions, then the update)

Order: `cd expo && firebase deploy --only functions:getTrailApiMaps,functions:getTrailApiGpx` (they now turn away an id of just "."), then
`eas update --branch main --environment production`, and close the app completely and open it twice. Nothing else about the trail finder changed.

- [ ] A trail that shows "Choose a Path" still lists its paths and draws the one you tap, with a signal. A trail service path still draws.
- [ ] A path whose GPX holds a single point is no longer drawn as a route; it says "This path's line isn't available right now." (Needs a
      trail whose map has one point; there is nothing to do if you cannot find one.)
- [ ] Save a trail that has more than 4 paths from OpenStreetMap (the phone keeps the lines of 4). Turn on airplane mode, close the app
      completely and open the trail from Saved. Tapping a path that is not among the kept 4 says "This path isn't saved on this phone.
      Connect to the internet to load it." instead of "Loading the path…" for ever. The 4 kept paths still draw with "Saved on this phone".
- [ ] Back online, open the same trail: the path you could not load now draws.

## Login screen, app icon, and signing in with Apple, Google and Meta (once, on the first build made after this change)

Needs a new native build (`eas build --platform ios --profile production`, then `eas submit`), not only `eas update`: the icon and the
Sign in with Apple capability are part of the app. Set up first, in `docs/SOCIAL_SIGN_IN.md`: the three providers on in Firebase, the Meta
app, and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and `EXPO_PUBLIC_FACEBOOK_APP_ID` set in EAS. Use a real phone signed in to an Apple ID, with the
build from TestFlight. Sign out first so the login screen shows.

**The screen**

- [ ] The top of the login screen is white, the rest black, and the line where they meet rises to the right at a steady slope (about the
      angle of a 25-degree ramp). The black ZOWN is on the white, clear of the line. "OWN THE / DAY" is white, on the black, clear of the line.
- [ ] Email, Password, a white Enter button, a white Sign in with Apple button, Google and Meta outlined side by side, "Forgot Password?" and
      "Don't have an account? Sign Up". Turn the phone's text size up: nothing overlaps (scroll if it needs more room).
- [ ] Email and password sign-in still work, and the wrong password still says "Invalid email or password".

**The icon**

- [ ] The home screen icon is the ZOWN wordmark, black on white, sharp (not blurry), filling the square with no corners cut off or empty border.
      App Store Connect accepts the build without an icon error.

**Apple**

- [ ] Tap Sign in with Apple. Apple's sheet opens. Hide-my-email or share-my-email both work. You land in onboarding on a first sign-in.
- [ ] Sign out, tap it again with the same Apple ID. You go straight home. The name from the first time is still on the profile.
- [ ] Close Apple's sheet without choosing: the login screen shows no message.

**Google** (needs the id)

- [ ] Tap Google. The system's sign-in page opens, and asks which account. A first sign-in lands in onboarding, a later one goes home.
- [ ] Close the page without signing in: the login screen shows no message.

**Meta** (needs the id; the person needs a role on the Meta app while it is in Development mode)

- [ ] Tap Meta. The Meta page opens. A first sign-in lands in onboarding, a later one goes home.
- [ ] Close the page: no message. With a Facebook account that has no role on the app, Meta refuses; the login screen stays as it was.

**When it goes wrong**

- [ ] Airplane mode, tap Google: it says it could not finish, or "Network error. Check your connection and try again.", and the buttons work again.
- [ ] Sign in with Google using an email that already has an email-and-password account. Firebase decides what happens: you either land in that
      same account, or the screen says "An account with that email already exists. Sign in the way you first did: email and password, or the
      other service." Either is fine for the alpha; note which one you get.
- [ ] A build made without the Meta id: tapping Meta says "Meta sign-in isn't set up yet."

## Deleting an account that signed in with Apple, and the public privacy page (once, after both are live)

Needs the app update (`eas update`, then close and reopen twice), the Apple key set as the two Firebase secrets, and
`firebase deploy --only functions:deleteMyAccount`, in that order (`docs/SOCIAL_SIGN_IN.md`, step 6). For the page, the site put online
(`docs/PRIVACY_PAGE.md`). Use a **throwaway** account: this erases it. Use a real phone signed in to an Apple ID.

**Deleting an account that signed in with Apple**

- [ ] Sign out. Tap Sign in with Apple, make a new account (hide-my-email is fine), finish onboarding.
- [ ] On the phone: Settings, your name at the top, Sign-In & Security, Sign in with Apple. **ZOWN HQ is in the list.**
- [ ] In ZOWN HQ: Settings, Delete Account, Delete Permanently, Yes, Delete. Apple's sheet opens (Continue with your Apple ID, then Face ID or
      passcode). After you confirm, "Erasing your data..." shows and you land on the login screen.
- [ ] Back in the phone's Settings, Sign in with Apple: **ZOWN HQ is gone from the list.**
- [ ] Tap Sign in with Apple in ZOWN HQ again with the same Apple ID: Apple treats it as new (it asks about name and email again) and you land in
      onboarding with an empty account.
- [ ] With another throwaway Apple account, close Apple's sheet when it opens during the delete: it says "Not deleted ... Nothing was deleted."
      The account is still there (log out and back in works), and trying the delete again works.
- [ ] An account made with email and password: Delete Account shows **no** Apple sheet and still deletes.
- [ ] If an account was signed in more than 5 minutes ago, the delete says "Sign in again first". Log out, sign in with Apple, delete: it works.

**The public privacy page**

- [ ] On the phone, open `https://zown-3c512-legal.web.app/privacy` in Safari. It shows the Privacy Policy, readable without zooming, and
      follows the phone's light or dark setting.
- [ ] Section 6 mentions that deleting an account disconnects ZOWN HQ from your Apple ID. Tapping privacy@zownhq.com opens a new email.
- [ ] The words match the in-app one (Settings, Privacy Policy).

## Launch splash, and going straight to Home when signed in (once, on the first update with it)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close
the app completely and open it twice. The splash is `components/ZownGlitchSplash.jsx`; what it draws at each moment is
`lib/zownGlitchSpec.js`. The first thing on screen is the phone's own launch screen: that is part of the native build (`app.json`, "splash"),
so it only changes with a new build. A build made before app version 1.0.1 has it black with the Z mark on it, and the jump from black to
white is expected there; from 1.0.1 it is plain white (see "A plain white launch screen" at the end of this page).

**Not signed in** (Settings, Log Out first, then close the app completely)

- [ ] Open the app. After the phone's launch screen the screen is white and the black ZOWN glitches in: slices of it shifted sideways with cyan
      and orange fringes, coloured blocks (cyan, orange, a dark red, a little green) and thin streaks, settling in about two seconds. Then it
      holds, perfectly clean, with one tiny flicker.
- [ ] About 3 seconds in, the white slides up (a bit under a second) and the login screen is under it: the wordmark at the top, the black
      below the diagonal line, "OWN THE DAY", the form. About 4 seconds in all.
- [ ] While the splash is on, tapping where Email will be does nothing (no keyboard). When it has slid away, the login works as before.
- [ ] The login screen looks as it did before the splash (white top, black below the line, wordmark at the top).

**Once per opening of the app**

- [ ] Sign in, then Log Out: the login screen shows at once, with no splash.
- [ ] Close the app completely and open it while signed out: the splash plays again.
- [ ] Open Forgot Password and go back: no splash again.

**Signed in**

- [ ] Close the app completely and open it while signed in: no splash. After the phone's launch screen you go straight to Home.
- [ ] An account that was created but never finished onboarding opens on the login screen, with the splash, as it did before.
- [ ] A Spotify sign-in coming back to the app (Settings, Connect Spotify) still returns to Settings.

**Not expected any more**

- [ ] There is no black glitch screen with the small Z mark, no animated Lottie splash, and no small logo on a white overlay.


## Recipes tab: picks for you, opening fast, quick actions, Cook with what I have (once, on the first update with them)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close
the app completely and open it twice. The screen is `app/recipes.jsx`. What it picks and why is `lib/recipePicks.js`; what it asks Spoonacular
for is `lib/recipeBrowse.js`; what it keeps on the phone so the tab opens with recipes on screen is `lib/recipeCache.js`; which recipes were
top picks on which days is `lib/recipeHistory.js`. The first opening after the update has nothing kept yet, so it shows a grey placeholder while
it fetches; every opening after that has recipes on screen at once.

**The top pick and the picks**

- [ ] A large card at the top, labelled "Top pick for dinner" (or breakfast to 10 AM, lunch to 3 PM, dinner to 9 PM, otherwise "a snack"). It has
      a photo, calories and time, small protein / carbs / fat chips (blue, orange, purple), up to three ticked reasons, and "Add to plan".
- [ ] Under "Picked for you" there is one line, for example "Sized for dinner: about 650 cal and 35 g protein." With an eating goal set (Nutrition),
      it also says "You have N cal and N g protein left today", and those numbers match the Nutrition screen. With no goal set it does not say what is left.
- [ ] Log a meal in Nutrition and come back: the "left" numbers have dropped by what you logged and the top pick may change to something that fits what
      is left. The tab does not show a loading placeholder when you come back.
- [ ] Finish a workout or a run, then open Recipes: some picks say "Good after today's workout".
- [ ] Each pick has its reason in a small line under it (for example "38 g protein: 63% of what you have left" or "Ready in 15 min").
- [ ] The same recipe is not the top pick three days in a row (look again tomorrow and the day after; yesterday's top pick can still be lower down).
- [ ] The picks are not all one ingredient (no more than two chicken dishes, and so on).
- [ ] "View All" shows more picks; "Show Less" goes back.
- [ ] Post-Workout, Meal Prep and Quick & Easy are rows under the picks, and a recipe you see at the top is not repeated in them. A row with
      nothing in it is left out.

**Diet, allergies and foods to avoid** (Profile, Edit, nutrition)

- [ ] With an allergy, a diet and a food to avoid set, look through the top pick, the picks, the rows, a chip and an ingredient search: none of the
      names contains the allergy or the food you avoid. (This is best-effort filtering by Spoonacular, not a medical guarantee.)
- [ ] Change the diet (for example to Vegan) and go back to Recipes: you see recipes for the new diet, never the old diet's recipes first.

**Opening fast**

- [ ] Close the app completely, open it and go to Recipes: recipes are on screen at once with no placeholder. With airplane mode on, the tab still shows
      the last recipes.
- [ ] The next morning: yesterday's recipes show at once and new ones replace them within a few seconds.
- [ ] Pull down: the recipes refresh.
- [ ] On a phone with nothing kept (just installed) and no connection: "Nothing to show right now" and a "Try again" button; with the connection back,
      pressing it fills the page.

**Chips and search**

- [ ] Breakfast, Lunch, Dinner and Snack each show recipes sized for that meal, with a line such as "Sized for lunch: about 550 cal and 30 g protein."
      High Protein, Low Carb, Vegan, Quick Meals and Post-Workout work as before; Vegan still leaves out your allergies.
- [ ] Choosing a chip ends a search and "Cook with what I have", and the other way round.

**Quick actions**

- [ ] The bookmark on a card saves the recipe without opening it: a spinner, then a filled bookmark, and it is in Saved Recipes. Pressing a filled bookmark
      asks "Remove Recipe?".
- [ ] Saving the same recipe twice does not make two copies (a recipe saved before this update is recognised by its name).
- [ ] Press a card: the recipe shows Calories, Protein, Carbs and Fat per serving as four tiles, and the bottom has "Add to Meal Plan" and "Save Recipe"
      (it says "Saved" for one you have).
- [ ] "Add to Meal Plan" asks for a day and a meal, saves the recipe if it was not saved, and says "Added to your plan" with "View plan", which opens the
      plan on that day with the recipe in that meal.
- [ ] "Add to plan" on the top pick opens the recipe and asks for the day and meal straight away.
- [ ] Saved Recipes is only there when you have saved something. Pressing a saved recipe opens it (it did nothing before); pressing and holding offers to
      remove it. A saved recipe shows its calories and protein / carbs / fat only when it has them.

**Cook with what I have**

- [ ] "Cook with what I have" (under the search bar) opens a sheet. Type "chicken, rice" and press Add or Done: two chips appear. The limit is five. The x
      on a chip removes it. "Find recipes" is greyed out with nothing in the list.
- [ ] The page says "Made with chicken, rice" and each recipe says "Uses 2 of your 2" and "Needs: ..." for what else it asks for. "Edit" reopens the sheet
      with the list; "Clear" goes back to the picks.
- [ ] An odd mix such as "chicken, rice, saffron" may say "Nothing used all of those. Try taking one out."

**Not expected any more**

- [ ] There is no "AI Recommendations" row, no "Featured" card, and no "No saved recipes" card when you have nothing saved.

## Log Out on the Profile page (once, on the first update with the fix)

JavaScript only: no rules, no functions and no new build. After CI is green, `eas update --branch main --environment production`, then close the
app completely and open it twice. The Log Out row is in `app/profile.jsx`; what it does is in `lib/logOut.js`. Before this update it only opened
the login screen and signed nobody out, so closing the app and opening it again went straight back to Home.

- [ ] Profile, Log Out, then Log Out again at "Are you sure you want to log out?": you are on the login screen.
- [ ] Close the app completely (swipe it away in the app switcher) and open it again: you are on the login screen, not Home.
- [ ] Sign in again: you reach Home with your own name and data.
- [ ] Settings, Log Out does the same thing: login screen now, and still the login screen after closing and opening the app.
- [ ] Profile, Log Out, then Cancel: you stay on Profile, and after closing and opening the app you are still signed in.

## Home: Recommended Workouts and Invite your friends

**Recommended Workouts** is JavaScript only. The row is four workouts from the Community Workouts library (`data/communityWorkouts.js`, the same ones
as on the Workouts tab), picked by `lib/homeRecommendations.js` for the level and the reported injuries on the profile: your own level first, then
easier ones, never a harder one, and none with an exercise that a reported injury rules out (`lib/injuryRules.js`). It used to be sessions worked out
by the Today's Session engine, and before that four invented workouts.

- [ ] Home, Recommended Workouts: four cards, each one of the workouts under Workouts, Community Workouts. Each says its length and level ("25 min ·
      Beginner"), how many exercises, what it needs, and its first two exercises. None says TODAY, and none is called HIIT Blast, Morning Yoga,
      Strength Core or Cardio Mix.
- [ ] Press a card: the workout opens. Go to Workouts, My Workouts: it is there, once. Back on Home, press the same card again: the same workout
      opens, and My Workouts has not got a second copy.
- [ ] Profile, Edit Profile, change your fitness level, go back to Home: the row has changed to that level's workouts.
- [ ] Profile, Edit Profile, report a knee injury, go back to Home: Goblet Gang and Living Room Reset, which both start with a squat, are not in the row
      for a beginner, and nothing with a squat or a lunge is.
- [ ] Today's Session, opened from the button at the top of Workouts, still starts at your preferred time with a full gym.

**Invite your friends** needs the two new functions (and nothing else on the server: no rules, no indexes). Deploy them first, then the update:

```
firebase deploy --only functions:getInviteStatus,functions:redeemInviteCode --project zown-3c512
eas update --branch main --environment production --message "Home: real Recommended Workouts and Invite your friends"
```

What it does: every person has a code (shown as `XXXX-XXXX`) made by the server the first time they open the Invite screen. A friend who types it in
gets 7 days of Pro, and so does the person it came from, for up to 5 friends. The numbers are `REFERRAL_RULES` at the top of
`functions/src/referrals.js` (change them there and redeploy; the screens say whatever the server says). The days are a Pro plan that ends on a date, written
to `entitlements/{uid}` with `source: 'referral'`, so every Pro check works on it and it ends by itself. A person who has bought a plan, or been given one by
hand, keeps it and is given no days. When purchases are connected, the RevenueCat function must not replace a plan that has `source: 'referral'` while it is
still running unless the person has bought one.

The link in the share message is the App Store page (`APP_STORE_LINK` in `lib/invite.js`). It only works once the app is on the App Store; for the TestFlight
alpha, put the public TestFlight link there instead.

Check it with two accounts, A and B, on two phones (B must be a new account, made in the last 14 days):

- [ ] A: Home, "Invite your friends" opens the Invite screen with a code like `K7P2-QX4M`, "0 Friends joined", "0 Pro days earned".
- [ ] A: "Share invite" opens the share sheet. The message has the App Store link and the code. Sending it to yourself works.
- [ ] B: Home, "Invite your friends", type A's code (lower case and no dash are fine), "Use code": "You're in! You now have 7 days of Pro". Settings, "Your plan"
      says Pro. The box is replaced by "You joined with a friend's code and got 7 days of Pro."
- [ ] A: reopen the Invite screen: "1 Friend joined", "7 Pro days earned", and A has Pro for 7 more days.
- [ ] B: a second try with any code says "You've already joined with a friend's code." B using A's own code on A says "That's your own code."
- [ ] A made-up code says "That code isn't right." Ten of those and the account is turned away.
- [ ] An account older than 14 days says "Codes only work for accounts made in the last 14 days."
- [ ] The Invite screen has a "Community" row at the bottom, which opens the Community (the Home banner used to be the only way there).
- [ ] Delete B's account in the app, then try B's code from a third account: "That code isn't right." (Deleting an account removes its code.)

## Creative workout names (once, on the first update with them)

JavaScript only: **one `eas update`, nothing to deploy.** Workouts, plans and programs that were named after a muscle, or after whatever the AI wrote
("Trap Bar Deadlift Day"), now have a short made-up name from a fixed list: Sweat Symphony, Plank You Next, Quad Squad, Deadlift & Chill. The list is
`NAME_POOLS` (workouts, matched to the muscles) and `PLAN_POOLS` (whole plans, matched to the goal) in `lib/workoutNames.js`. The same workout gets the same name
on every phone, with no AI call, so it works offline and costs nothing.

```
eas update --branch main --environment production --message "Creative workout names"
```

- [ ] Home, Recommended Workouts: each card has a made-up name in bold, the muscles in the smaller line under it ("Chest, Back and Core"), then the time and
      exercise count. The cards on the row have different names from each other.
- [ ] Press a card: Today's Session has the same name at the top with the muscles under it. Switch the time (15, 30, 45, 60 min) or the equipment: the name
      changes with it, and each one is the same every time you come back to it.
- [ ] Today's Session, once the AI's words are in (a few seconds): the reasons are reworded, but the **name does not change**, and the caption now says
      "The reasons are worded by AI ...". Swap or drop an exercise: the session keeps a made-up name.
- [ ] Start the workout and finish it: Workout History has the made-up name. (Workouts finished before this update keep the names they had.)
- [ ] Workouts tab, Recommended For You: tap Get Recommendation (a Pro feature; a Free account goes to the plans). The card shows a name for the whole plan above
      "Based on your recent workouts and goals", and each of the first three days has its own bold name with what it trains underneath ("Upper Body Push").
      No two days have the same name. Close the app and open it again: the names are the same.
- [ ] Quick Workout: the saved workout has a made-up name, the same as day one of the plan on the Workouts tab, and none is called after an exercise.
- [ ] Training Programs: the three programs are Sweat Symphony (9 weeks, 3x/week), Split Decision (4x/week) and Push Pull Powerhouse (6x/week). The line under each
      still says what it is, and the program you were already on keeps your progress.

To add or change a name, edit the lists in `lib/workoutNames.js` and keep each workout list at 12 or more names and each plan list at 8 or more (the tests fail if a list is
short, a name repeats, or a name is an exercise). Workouts already saved keep the name they were saved with. Adding or removing a name in a list moves which workout gets which name from then
on, so a session you have seen before may show a different name after the edit.

## Run and hike recording with the phone locked (once, on the first build with expo-task-manager)

Needs a new native build, not only `eas update`: `expo-task-manager` is a native module, and the HealthKit background-delivery entitlement
is gone from `app.json`. A build made before this one keeps recording only while the app is open, and an update can't change that.

```
cd expo
eas build --platform ios --profile production
eas submit --platform ios --latest
```

`eas submit` asks you to sign in to Apple in the terminal. Do this check on the TestFlight build, outdoors, with a real phone. If you still
have a build from before this one, do the first walk on it, to see the gap this fixes.

- [ ] Open the app: no red error screen, and you are signed in (sign in if it asks, because this is a new install).
- [ ] Apple Health still works: open the Health page, allow access if it asks, and the steps load as before.
- [ ] Start a run. If iOS asks for location access, allow it (While Using or Always). A blue bar or pill shows at the top of the screen once the run is
      recording.
- [ ] Lock the phone and walk for **five minutes**, then unlock it. The time shows about five minutes more and the distance kept counting, with no gap
      or straight line across the route on the map.
- [ ] Finish the run. It is in the Running Log (Profile) with that distance and time, and Home's Calories card counts it.
- [ ] Start a hike and do the same for two minutes with the phone locked. The route has no gap.
- [ ] On the older build (if you kept one): the same walk shows a gap, or the run stopped. That is the problem this build fixes, so it is not a fault on the new build.
- [ ] Firebase console, `users/<your uid>/data/progressSyncDebug`: the temporary note the app used to write at every start is no longer updated by this build.
      Documents already written stay where they are, and nothing reads them.

## Where testers go, and updates that wait for the next launch (once, on the first update with them)

This is an app update (`eas update`), not a new native build. The events need the phone's own analytics module, which is in any build made
after analytics was added (see "Analytics" above), so they show for the TestFlight builds and not in Expo Go. They carry names only: the
screen, how someone signed up, the plan feature a paywall was opened for, the meal slot, the kind of outing. Never a weight, a calorie
figure, a distance or anything typed. Open the Realtime report (Firebase console, Analytics, Realtime) on a signed-in test phone: event names
show within a minute or two. The Events table fills in within a day. The values on an event (`screen_name`, `method`, `feature`, `meal_slot`,
`activity`) only show in reports once they are registered as custom definitions in Google Analytics; Realtime lists the names.

Use a new test account for the first five, because `sign_up`, `onboarding_completed` and `first_workout_completed` only happen once per account.

- [ ] Create an account with a new email. `sign_up` shows up once. Signing out and back in sends no second `sign_up`.
- [ ] Go through the setup to the end (Skip for now on the last step is fine). `onboarding_completed` shows up once.
- [ ] Move around: Home, Nutrition, a workout, Settings. `screen_view` shows up for each screen you open. The screen names are the route's
      name, like `workout/[id]`, never an id or something you typed.
- [ ] Finish a workout all the way. `workout_completed` and `first_workout_completed` both show up. Finish a second one: only `workout_completed`.
- [ ] Open Settings, then the "Your plan" row. `paywall_viewed` shows up once.
- [ ] Log a food in any meal. `meal_logged` shows up.
- [ ] Record a run for at least 15 seconds and End Run. `run_finished` shows up once. A run ended under 10 seconds is not saved and sends nothing.
- [ ] A day later: Firebase console, Analytics, Events lists `sign_up`, `onboarding_completed`, `first_workout_completed`, `paywall_viewed`,
      `meal_logged`, `run_finished` and `screen_view`, with counts.

An update now waits for the next launch instead of restarting the app. After the next `eas update`:

- [ ] Open the app and stay on Home for a minute or two, using it (open a page, scroll). The app does **not** restart by itself.
- [ ] Open Settings. It does **not** restart when you open it either.
- [ ] Close the app completely (swipe it away) and open it again. Settings, Current Update shows the new update's id.
- [ ] Settings, Check for Updates when you know an update is waiting: the app restarts straight away (you asked for it). With nothing new it says "Up to date".

## Log out leaves nothing behind (once, on the first update with it)

This is an app update (`eas update`), not a new native build. Log Out on the Profile page and Log Out in Settings now run the same function (`lib/logOut.js`): it signs out, disconnects Spotify and Apple Music, clears everything the app holds in memory and removes everything it saved on the phone. It sends nothing to the cloud, so the first account's data in the cloud is not touched. This is the two-accounts check, and it needs one phone, an account that already has data (call it A) and a brand-new account (B, a new email).

Before you start, make sure A has these, with a signal so they reach the cloud: a finished run (Running, 15 seconds is enough), something in Health (log a glass of water or a weight) and a saved recipe (Recipes, save any). Give it half a minute.

- [ ] On A: Settings, Log Out, confirm. You land on the login screen.
- [ ] Create the brand-new account B on the same phone (a new email; Skip for now on the setup is fine). On B, run history is empty (Running).
- [ ] On B, Health shows nothing of A: no weight, no water, no steps.
- [ ] On B, Recipes, Saved is empty, and so is the grocery list.
- [ ] On B, Home shows nothing of A: no streak, no XP, no workouts. If A had connected Spotify, Settings on B says it is not connected.
- [ ] Log out of B from the Profile page this time (Profile, Log Out, confirm). Close the app completely (swipe it away) and open it again: you are on the login screen, not on Home.
- [ ] Log in as A. After a few seconds A's run history, Health entries and saved recipe are all back (they come from the cloud).
- [ ] If A was in the middle of a hike recording when it logged out, B is not asked to pick up an unfinished hike.

One thing to know: whatever had not reached the cloud yet is gone after a log out, because nothing is left behind on the phone. A run recorded with no signal and not yet synced is the example. If anything of A shows on B, do not log back in as A; note which screen it was on.

## Messages: the first message to someone new, and two missing indexes (once: indexes first, then the update)

This is an app update (`eas update`) plus one indexes deploy. It does not touch the rules, so there is no rules deploy. Two things were wrong. Sending the first message to someone you had never messaged was refused (the app read the conversation first, and the database does not let anyone read a conversation that does not exist yet), so your text came back into the box. And a new thread did not show a message after it was sent, until you left it and came back (its live messages had been refused too, and never started again). The indexes are the other half: the conversation list and the community stats the coach reads each needed an index that was not in `firestore.indexes.json`.

Needs two phones, with accounts A and B that have never messaged each other (or A and a friend who has not been messaged). Do the first check on the build that is live now, before the update: it tells me whether the first message really fails today.

**Before the update (the build that is live now)**

- [ ] A: Messages, the + at the top, pick B, type "hello" and send. If the send fails and "hello" goes back into the box, the bug is confirmed. If it goes through, tell me: the first-message part of this build shrinks to the live-messages fix and the rules test, and the rest below still applies.

**The indexes (do this before the update, once CI is green)**

1. In the Firebase console, Firestore, Indexes, Composite: look at what is listed. If the two new ones are already there (an error link in the logs makes them), that is fine, the deploy leaves them.
2. Save what is live before changing anything: `cd expo && firebase firestore:indexes --project zown-3c512 > /tmp/live-indexes.json`. Open it. It should list workouts (userId, date), goals, aiRecommendations and raceEntries. If it lists anything else, tell me before you deploy: the file does not have it.
3. `cd expo && firebase deploy --only firestore:indexes --project zown-3c512`. If it asks whether to delete indexes that are live but not in the file, answer **No** (`n`), then tell me which ones it named.
4. In the console, both new indexes (conversations: participantIds, updatedAt; workouts: completed, date) go from Building to Enabled. That takes a minute or two. Wait for Enabled before the phone check.

**After the update (close the app completely and open it twice)**

- [ ] A: Messages, +, pick B, type "hello", send. The box empties, "hello" appears in the thread within a second or two (not only after leaving and coming back), and the conversation is at the top of A's Messages list.
- [ ] B: Messages shows the conversation from A, with A's name (not "Zown User") and "hello" as the last message. Open it: "hello" is there. If B already had Messages open when A sent, it shows up without a refresh.
- [ ] B replies. A, with the thread open, sees the reply at once.
- [ ] A starts a conversation with a third person another way and sends: tap another person's name on a post in Community, or search for them on the Social page. It goes through the same way.
- [ ] A: send a second message in the conversation with B. The conversation is still at the top, with the new last message, and B's name and photo are still right (nothing turned into "Zown User" or "Chat").
- [ ] Messages loads with the newest conversation first, and keeps that order after a pull to refresh.

If the very first message still fails after the update, do not deploy anything else: tell me what the app showed. That means the database refuses a first write I did not expect, and I would send the fix as its own step (it would be a rules change).

## Notifications switch, the real Achievements page, and fewer switches that did nothing (once, on the first update with them)

This is an app update (`eas update`). Nothing is deployed to Firebase. Three things changed.

- The one **Notifications** switch now controls something. The app sets three kinds of alert on the phone: calendar reminders, the alert when a fast reaches its goal, and cooking timers. With the switch off, none is set and the ones already set are cleared. Turning it back on sets the calendar's reminders again, and the fasting alert for a fast that is running (Home must be open for that one, because the fasting card is what knows the fast). The switch is in Settings and on Profile, Notifications. The hike off-route warning is a safety alert and is not turned off by it.
- The app now shows a notification that arrives while Zown HQ is open in front. It never did before (the part that allows that was never switched on), so a cooking timer or a reminder that came due while you were using the app was silent.
- Settings and Profile, Notifications lost the rows that saved a value nothing read: Workout Reminders, Achievement Alerts, Social Activity, Nutrition Reminders, Weekly Summary, Quiet Hours, Profile Visibility, Activity Sharing, Allow Friend Requests, Temperature and Start of Week. Show in Leaderboards stays, because it works.
- Profile, Achievements, View All used to open a page with typed-in numbers ("12 / 20 Achievements Unlocked", "2,550 XP"). It now opens the real page, which shows your XP, level, photo, badges and achievements.

You need one phone, with notifications allowed for Zown HQ in the phone's own Settings (if nothing in the app has asked yet: starting a fast asks, and so does adding a calendar event with a reminder).

**Cooking timer, with the app open**

- [ ] Open a recipe, start Cooking mode and go to a step that mentions a short time (a 1 or 2 minute step is best). Tap "Start ... timer" and stay in Zown HQ. When the time is up, a banner from Zown HQ ("Timer done") appears at the top of the screen while the app is still in front, and the screen says "Time is up".

**The switch**

- [ ] Settings: the Notifications section has one row, "Notifications", with "Calendar reminders, fasting goal alerts and cooking timers". There are no Workout Reminders, Achievement Alerts, Social Activity or Weekly Summary rows. Units has Distance Units and Weight Units only. Privacy has Show in Leaderboards only.
- [ ] Profile, Notifications: one switch, a line saying the phone's own Settings also have to allow notifications, and no Quiet Hours.
- [ ] Turn the switch off on one of these screens and open the other: it is off there too.
- [ ] With the switch on, add a calendar event that starts about 12 minutes from now, with the reminder "10 min before". Lock the phone. About 2 minutes later the reminder arrives.
- [ ] Turn Notifications off. Add another event about 12 minutes away with the reminder "10 min before", and lock the phone. No reminder arrives.
- [ ] With the switch still off, open Cooking mode and start a short timer, then lock the phone. Nothing arrives when it ends (the clock on screen still counts down).
- [ ] Turn the switch on again and add one more event with a reminder: its reminder arrives.
- [ ] Close the app completely and open it. The switch is still where you left it.

**Achievements**

- [ ] Profile, Achievements, View All opens a page titled ACHIEVEMENTS. The XP and level match the ones on Profile (this page used to read them from fields that are never filled in). Your photo is in the ring, or your first initial if you have none. The ring is filled as far as your progress to the next level.
- [ ] Badges lists all of them (15), not nine, the ones you have unlocked in full and the rest faded. The list under it is the 15 achievements, the ones you have unlocked first, with "N OF 15 UNLOCKED" above it. No "12 / 20", no "2,550 XP", no "Season 01", no "Challenge 1".
- [ ] The arrow at the top left goes back to Profile.

If a reminder still arrives with the switch off, tell me which kind it was (calendar, fast or cooking timer) and whether you turned the switch off before or after setting it: that tells me where it was set from.

## Locked-down back end: Instagram import, nutrition targets, two deleted functions and the mesh service (once: deploy, one Google Cloud command, no app update)

This build is the server only. Nothing changes in the app, so there is no `eas update` and nothing to open twice. Four things changed.

- **Instagram recipe import** (the `instagramEmbed` function) fetches only an `https` link to `instagram.com` or `www.instagram.com`, judged on the real address, so `instagram.com.example.com` and `example.com/instagram.com` are refused. It follows a redirect only when it leads to one of those two addresses. Its errors no longer say what the page looked like (status, size, title); they are a few plain sentences, and the details go to the function's log. The `instagr.am` short links, which the app also counts as Instagram, are refused now: the plan names only the two addresses. If you ever import from one, tell me.
- **Nutrition targets** (`getNutritionRecommendations`) are limited to 5 a day per person on every plan, counted the way the Coach's messages are (the day ends at midnight Eastern), and a request that fails before you get your numbers is given back. The Nutrition page asks at most once per visit, and only when the targets are over 14 days old, so you will not reach 5. If it ever is refused, the app keeps the targets it has.
- **`getProgressSummary` and `sendWorkoutReminder` are deleted.** Nothing in the app calls either (the app's reminders are set on the phone itself).
- **The 3D body mesh service** (`anny-mesh-service` on Cloud Run) can start at most 3 copies at a time, and its README's deploy command carries the same flag, so a redeploy keeps the cap.

**Deploy, once CI is green, in this order**

```
cd expo && firebase deploy --only functions:instagramEmbed,functions:getNutritionRecommendations --project zown-3c512
firebase functions:delete getProgressSummary sendWorkoutReminder --region us-central1 --project zown-3c512 --force
gcloud run services update anny-mesh-service --region us-central1 --project zown-3c512 --max-instances 3
```

If a delete says a function is not found, it was already gone, which is fine. If `gcloud` is not available in the Codespace, do the third step in the Google Cloud console instead: Cloud Run, `anny-mesh-service`, Edit & deploy new revision, in the scaling settings set Maximum number of instances to 3, then Deploy.

**A billing alert on the project** (a warning email, not a spending cap, so it will not stop anything): Google Cloud console, Billing, Budgets & alerts, Create budget. Scope it to the project `zown-3c512`, pick a monthly amount you would be unhappy to pass (25 dollars is a reasonable start; it is only a warning), keep the alerts at 50%, 90% and 100%, and leave your email on it.

**Checks**

- [ ] Firebase console, Functions: `getProgressSummary` and `sendWorkoutReminder` are gone, and `instagramEmbed` and `getNutritionRecommendations` are listed with a new deploy time.
- [ ] Google Cloud console, Cloud Run, `anny-mesh-service`: the revision shows a maximum of 3 instances.
- [ ] Google Cloud console, Billing, Budgets & alerts: the budget is listed for `zown-3c512`.
- [ ] From the Codespace, a link that is not Instagram's is refused without anything being fetched. Each of these prints `{"error":"Send the link to an Instagram post."}`:
      `curl -s -X POST https://us-central1-zown-3c512.cloudfunctions.net/instagramEmbed -H "Content-Type: application/json" -d '{"url":"https://example.com/p/abc/"}'`
      `curl -s -X POST https://us-central1-zown-3c512.cloudfunctions.net/instagramEmbed -H "Content-Type: application/json" -d '{"url":"https://instagram.com.example.com/p/abc/"}'`
- [ ] `curl -s https://us-central1-zown-3c512.cloudfunctions.net/instagramEmbed` (a GET) prints `{"error":"Method not allowed"}`.
- [ ] On the phone, Recipes, import a recipe from an Instagram post whose caption holds the recipe (a normal `https://www.instagram.com/p/...` or `/reel/...` link). The recipe comes in as before. This is the check that matters: if it now fails, tell me what the app showed, and do not redeploy anything else.
- [ ] Optional, Pro or Legend: Body Scan, build the 3D body. It still builds (the first one after a quiet spell takes a minute or two to start, as before).

## An honest Shop tab (once, on the first update with it)

This is an app update (`eas update`). Nothing is deployed to Firebase. The Shop was a mock-up that looked finished, and App Review rejects placeholder content that looks real. It stays as a tab, and now says plainly that it is not open.

- **The Shop tab** (`app/shop.jsx`) says "Coming soon" next to its title and in a grey note that the items are samples and nothing can be bought yet. The cart badge that always said 2 is gone, with the search, cart and heart buttons, "View All", "Clear" and "Join". The cards, categories, looks and banners used to be buttons that did nothing when tapped; they are plain labels now. The Digital Try-On banner says "Coming soon" where it said "Try Now", and the rewards line says it is coming soon instead of offering XP on purchases. The sample items are still there as a preview.
- **The product page** (`app/shop/product/[id].jsx`) has no reviews and no "4.5 (128 reviews)" (the three reviewers were made up). Add to Cart is greyed out and disabled, a note says it is a sample item, and the share icon, which did nothing, is gone.
- **Digital Try-On** (`app/shop/try-on.jsx`): the preview badge says "Coming soon" instead of "AR Preview". Save Look (which said "Your look has been saved." without saving anything) and Share are gone.
- The product page cannot be opened from the Shop tab. It could not before either (tapping a card did nothing), so it is not part of the phone check; a test looks at it. Digital Try-On can be opened: since the Try-On build, the banner on the Shop tab opens it (see "Try-on on your own body" below).

You need one phone.

- [ ] Open the Shop tab. "Coming soon" sits next to the title, with the grey note under it. There is no red number on a cart, and no search, cart or heart icon anywhere.
- [ ] Tap around: a product card, a look, a category, the Digital Try-On banner, the rewards banner, a Recently Viewed item. Nothing opens, nothing is highlighted, and nothing shows "View All", "Clear", "Join" or "Try Now".
- [ ] Scroll to the bottom and back. The bottom tab bar still works from the Shop tab (tap Home, then Shop again).

If anything on the Shop tab still reacts to a tap, or a number still sits on a cart, tell me where.

## Report, Block and the Terms step (once: deploy the rules first, then the update)

This is a rules deploy and an app update (`eas update`), in that order. Nothing else is deployed. The order matters: Report and Block write to two places the old rules do not know (`reports` and `users/{you}/blocks`), so a phone that gets the update before the rules shows "Couldn't send the report" and "Couldn't block".

What changed.

- **Report.** Other people's posts, comments and messages have a three-dot button with Report and Block. Report asks why (seven reasons, the last is "Something else"), then writes one record in `reports`: who reported, what, whose it is, why, a copy of the words, and when. Only the reporter can create one, and only one per thing (the record is named after the reporter and the thing, so a second report of the same post is refused, and the app says "Already reported"). Nobody can read, change or delete a report from the app. You read them in the Firebase console.
- **Block.** Blocking someone hides their posts and comments from you (Community and Social), takes your conversation with them off Messages, and leaves them out of the New Message picker. The rules refuse a new conversation or message between two people when either has blocked the other, in either direction. Settings, then Blocked people, lists everyone you blocked, each with Unblock. They are not told.
- **Terms.** The last step of Create Account has a box to agree to the Terms of Service and Privacy Policy. Both documents open from that line. Under it is the no-tolerance line. Create Account does nothing until the box is ticked. The Terms of Service (section 4) say the same thing.
- **Moderation.** The owner of a post can now delete any comment on it (before, only the comment's author could). A basic word list is checked before a post, an edit to a post, or a comment is saved. The list is `BLOCKED_WORDS` in `lib/wordFilter.js`: one word or short phrase per line, lower case. Add a word and it is blocked on the next update.

**Read the wording and approve it.** These are the two places the no-tolerance wording is.

- On the last step of Create Account: "ZOWN HQ has no tolerance for objectionable content or abusive users. Posts, comments and messages that break the rules are removed, and people who abuse others lose their account. You can report anything you see and block anyone, at any time."
- In the Terms of Service, section 4: "ZOWN HQ has no tolerance for objectionable content or abusive users. You can report any post, comment or message, and block any person, from inside the app (a block can be undone in Settings, under Blocked people). We review reports, remove content that breaks these Terms, and end the accounts of people who abuse others."

Those sentences are a promise: if you would rather not promise to end accounts, or want a different time frame, tell me and I will change both before the update goes out. Apple (Guideline 1.2) expects reports to be acted on within 24 hours, so look at `reports` in the console at least once a day once this is live.

**Deploy the rules first, once CI is green**

```
cd expo && firebase deploy --only firestore:rules --project zown-3c512
```

The deploy compiles the rules before it uploads anything. If it prints an error, nothing was deployed: send me the error. Then run the ship paste and `eas update`.

**Checks (two phones: accounts A and B, close the app completely and open it twice after the update)**

Set up: B writes a post in Community. A and B each comment on it. B sends A a message.

*Report*

- [ ] A: on B's post, the three dots at the top right of the post open a menu: Report post, Block (with B's name), Cancel. On A's own post the dots open the Edit / Delete menu as before, with no Report or Block.
- [ ] A: Report post, pick "Spam or a scam". "Report sent". Do the same on the same post again: "Already reported".
- [ ] A: the three dots on B's comment open Report comment and Block. Report it: "Report sent". On A's own comment there is no Report and no Block, only Delete.
- [ ] A: in the thread with B, the dots next to B's message (or pressing and holding it) open Report message and Block. Report it: "Report sent". A's own messages have no dots.
- [ ] Firebase console, Firestore, `reports`: three documents named `<A's uid>_post_<id>`, `<A's uid>_comment_<id>` and `<A's uid>_message_<id>`. Each has `reporterId` (A), `kind`, `targetId`, `targetPath`, `targetAuthorId` (B), `reason`, `text` (a copy of the words) and `createdAt`. Open each `targetPath` in the console: it is the post, comment or message that was reported.

*Block*

- [ ] A: the three dots on B's post, Block, then Block again in the question. B's posts disappear from Community and from Social without leaving the page. Open a post that A and B both commented on: B's comment is gone and A's is there.
- [ ] A: Messages. The conversation with B is gone. The + picker does not list B.
- [ ] B (who has not blocked anyone): open the conversation with A and send "hello". An alert says "Message not sent" and "This message couldn't be sent. You may not be able to message this person.", and "hello" is back in the box. Nothing in it says who blocked whom.
- [ ] A: Settings, Blocked people. B is listed, with Unblock. Unblock, then Unblock again in the question. B's posts and comments are back, the conversation is back on Messages, and B's "hello" can now be sent.
- [ ] A: open the thread with B, the three dots at the top right, Block. It asks first, then takes A back to Messages with the conversation gone. Settings, Blocked people lists B. Unblock B again.
- [ ] A: log out and log in as another account. Settings, Blocked people is empty (A's list does not follow the phone).

*Moderation*

- [ ] B (owner of the post): the three dots on A's comment on B's post show Delete comment (and Report and Block). Delete it, confirm: the comment goes and the comment count goes down by one. On a comment on a post that is not yours, written by someone else, there is no Delete.
- [ ] A new post, an edit to a post, and a comment each refuse a word from the list ("That has language that isn't allowed on ZOWN HQ. Please change it and try again."). Use a word you are sure is on the list. The same post without that word goes through. Ordinary words are never refused ("class", "assess", "Scunthorpe", "5K PR").

*Terms*

- [ ] Log out. Create Account: steps 1 and 2 are as before. Step 3 shows the three levels, then an empty box with "I agree to the Terms of Service and Privacy Policy.", then the no-tolerance line, then Create Account.
- [ ] Pick a level and tap Create Account without ticking: "Agree to continue".
- [ ] Tap "Terms of Service": the Terms open, section 4 has the no-tolerance sentence, and the back arrow returns to step 3 with your level still picked and the box still empty. The same for "Privacy Policy". Neither one sends you to onboarding.
- [ ] Tick the box and tap Create Account: it works as before and you land on onboarding.

If the Terms open and then drop you at onboarding or back at the first step, tell me which one: that is the redirect I exempted in `app/_layout.jsx`.

**Things this build does not do**

- The login screen's Apple, Google and Meta buttons create an account without the Terms step. The plan did not include it. Tell me if you want it.
- Admins can delete any comment through the rules (anyone in the `admins` collection), but the app has no screen for it. Do it in the console.
- A word list is a first line, not a moderator. It misses anything spelled in a way nobody thought of. That is what Report is for.
- The comment count on a post still counts comments from people you blocked.
- With no connection, Report and Block wait for it instead of failing (the database holds the write until it can send it). The reasons list stays on the screen with its spinner until then.
- A test for each new rule is in `rules-tests/social.test.js` and runs in CI only (it needs the Firestore emulator). If CI is red on `Firestore rules`, do not deploy the rules.

## Limits in the rules, counts kept by the server, one challenge set per period (once: the update first, then the rules and functions together)

Three changes, and the order they go out in matters. **The app update goes first.** Once the new rules are live they refuse any phone that still writes a like, comment or share count itself, so a phone on the old version could no longer like anything cleanly.

**What changed**

- **Length limits.** A post and an edit to a post can be 2000 characters, a comment 1000, a message 2000. The boxes stop typing at those numbers, and the rules refuse anything longer, so a long paste is cut off rather than refused after you press send.
- **The name and picture on a post, comment or message must be the ones on the person's profile.** The profile is the person's own document, `users/<uid>`: `name` and a new field, `profileImage`. Just before the app writes a post, a comment or a message, it reads that document, fills in whatever it lacks (the first post a person makes after the update saves their picture address to `profileImage`), and puts exactly what the profile holds on the post. The name already on the profile always wins, so a post made from a screen that holds a different "display name" is still posted under the profile name. A person whose profile has no name anywhere is shown as "Zown User". On a conversation the rule checks only the sender's own entry (their name and picture); the other person's entry is only ever shown back to the sender.
- **The app no longer writes the like, comment or share count.** A like is one document named by the person's id under the post (`communityPosts/<post>/likes/<uid>`), so a double tap is one like. Six functions (`onPostLiked`, `onPostUnliked`, `onPostCommented`, `onCommentRemoved`, `onPostShared`, `onShareRemoved`) keep `likeCount`, `commentCount` and `shareCount` equal to those documents, a second or two after each one appears or goes. Each event is counted once, even if Firebase delivers it twice. The rules refuse any client write to the three counts, including the author's own. The heart and the number do not wait for the function: this phone adds its own like to the number it was showing, until the real count comes in or 8 seconds pass.
- **A share is one document per person** (`communityPosts/<post>/shares/<uid>`), so the share count is the number of people who shared the post, not the number of times. Sharing the same post a second time changes nothing.
- **Deleting an account no longer edits other people's counts itself**; the functions lower each count as the person's like, comment or share document is removed. Before, doing both would have lowered a count twice.
- **Challenges.** The day, week, month and season are cut at midnight in New York, the same cut the AI limits use, not at midnight UTC. At 8 PM Eastern the daily challenge is still today's. Each set has a fixed document id for its cadence and period (`daily_day-2026-11-03`, `weekly_week-2026-11-02`, `monthly_month-2026-11`, `seasonal_season-fall-2026`), and is written with "create, fail if it exists", so two people opening Challenges at the same moment on a new day produce one set. A challenge's start and end are now midnight to midnight Eastern, so the progress bar counts the workouts, runs and hikes of the person's own evening in the right day.

**Order**

1. Paste the apply steps and the ship step. Wait for CI. **This is the first run of the new rules tests (the `Firestore rules` job).** If it is red, do not deploy the rules; send me the failure.
2. `cd expo && eas update` (the same command as before). Close the app completely and open it twice on both phones.
3. Do the "before the deploy" checks below.
4. Deploy the rules and the functions together, from `expo`:

```
cd expo && firebase deploy --only firestore:rules,functions:onPostLiked,functions:onPostUnliked,functions:onPostCommented,functions:onCommentRemoved,functions:onPostShared,functions:onShareRemoved,functions:generateChallenges,functions:deleteMyAccount --project zown-3c512
```

The deploy compiles the rules before it uploads anything; if it prints an error, nothing was deployed. If it complains about Eventarc or a service agent while creating the new functions, wait a few minutes and run the same command again.

Do not wait long between steps 2 and 4. Until the functions are live, nothing moves the counts, so a like or comment made on the new version is not counted (the heart fills and the number goes back after a few seconds). Those few are not recounted afterwards; fix them by hand in the console if anyone cares. People still on the old version keep working until the deploy.

**Checks (two phones: accounts A and B)**

*Before the deploy (update installed on both phones, old rules, new functions not live yet)*

- [ ] A writes a post in Community. It appears with A's name and picture, as before. B comments on it, and B sends A a message. All three go through.
- [ ] Firebase console, Firestore, `users/<A's uid>`: there is a `profileImage` (the address of A's picture) and the `name` is A's name. Same for B after B's first post, comment or message.
- [ ] A likes B's post: the heart fills and the number goes up by one. After about 8 seconds the number goes back (nothing is counting yet). That is expected here.

*After the deploy*

- [ ] **Double-tap a like.** A, on B's post, two quick taps on the heart. The heart is filled, and the number goes up by exactly one and stays there a few seconds later. In the console the post's `likeCount` is one higher, and `communityPosts/<post>/likes` holds one document named by A's id.
- [ ] A taps the heart once more: it empties and the number goes back down by one; the like document is gone.
- [ ] A comments on B's post: the comment count goes up by one within a few seconds. A deletes the comment: it goes back down by one.
- [ ] A shares B's post through the phone's share sheet and completes it: `shareCount` goes up by one and `communityPosts/<post>/shares/<A's uid>` exists. A shares the same post again: nothing changes, and no error shows.
- [ ] Posts, comments and messages made after the deploy still go through, with the right name and picture.
- [ ] Paste a few thousand characters into the new post box, the comment box and the message box: each stops typing (2000, 1000 and 2000).
- [ ] Console, `communityPosts/<post>/counterEvents`: one small document for each change in the counts. They are how a repeated delivery is told from a new one. Leave them alone.

*Challenges*

- [ ] At about 8 PM Eastern, open Challenges. The daily challenge is the one from the afternoon, not a new one, and the progress is the same. (Before this build, a new daily appeared in the evening.)
- [ ] Just after midnight Eastern, open Challenges once: a new day's set appears (daily, plus a new week, month or season only when one has started).
- [ ] **Two phones, one new day.** On the first morning when there is no daily set yet, open Challenges on both phones at the same moment. The console `challenges` collection shows one new set, whose ids are `daily_day-<date>` (and `weekly_week-<Monday>`, and so on, for whichever were missing), and both phones show the same challenge.

*Optional, with a throwaway account*

- [ ] Make a third account C, like and comment on A's post and share it, then delete C's account (Settings). A's post goes back down by one for each of the three, once, a few seconds later.

**If something goes wrong**

- **The Challenges screen shows two sets for the same day or week.** One is an older challenge with a random id. Delete the one whose id is a string of random letters, not `daily_day-...`, in the console. The first day after the deploy can do this.
- **Someone still on the old version, after the deploy,** cannot post, comment or send a message until the update reaches them (the app shows its usual error), and a like from them counts but the heart looks empty until the feed refreshes.

**Things this build does not do**

- **The name check keeps the name and picture consistent with the profile; it does not make them unique or prove who someone is.** A person can still set their own profile name to any name. What it stops is a post, comment or message that carries a name or picture that is not on the poster's profile.
- **The counts on posts that already exist are not recounted.** They stay as they were, and some may already be off (a double tap before this build added two). Only likes, comments and shares from the deploy onwards move them.
- **The share count is people, not times.**
- A post's likes, comments and shares are left behind when the post itself is deleted, as before.
- A test for each new rule is in `rules-tests/social.test.js`, and the counters, the period cuts and the challenge ids have their own tests; the rules tests run in CI only (they need the Firestore emulator).

## Sign-up asks for age and keeps blanks blank; sign-in follows Firebase (once, on the first update with it)

An app update only: no rules and no functions to deploy. It needs the Build 9 deploy to be done already, because removing an under-13 account uses `deleteMyAccount`.

**What changed**

- **Date of birth is required in onboarding (About You).** It is typed as `YYYY-MM-DD` (`1995/4/12` and `1995.04.12` are read the same way). A blank, a date that cannot exist (31 February), a date in the future, or a date more than 120 years ago is refused with a sentence under the box.
- **Under 13 cannot continue.** The person gets a screen that says ZOWN HQ is for ages 13 and up and that the account they just made has been removed. The account is removed with the same function Settings → Delete Account uses (`deleteMyAccount`), then the phone is cleared the way Log Out clears it. The date they typed is never saved. If the function refuses (see "If something goes wrong"), the screen says so and gives `privacy@zownhq.com`, and the person is still signed out. The age is worked out on the phone's own calendar: someone turning 13 tomorrow is 12 today. The minimum is one number, `MIN_AGE` in `lib/ageGate.js`.
- **A blank height or weight stays blank.** Before, a blank became 175 cm and 70 kg (or 5 ft 7 in and 150 lb) and was saved as if the person had said it. Now it is saved as blank. Feet alone is a height (6 ft is 6 ft 0 in); inches alone is not. The date of birth also lost its made-up `1995-01-01`, and the age is worked out from the date typed.
- **Anything that needs a blank number asks for it.** On Nutrition, when there is no calorie target yet and the height, weight or age is missing, the ring is replaced by a card that names what is missing ("Add your height and weight") with a button to Edit Profile. Once the numbers are saved and you come back to Nutrition, the target is worked out and the ring appears. The Coach is told which numbers are not on file and to ask for them instead of guessing. The nutrition and workout functions were already sent only the numbers that exist.
- **Finish stamps the profile with `onboardedAt`**, the time Finish was pressed (saved to `users/<uid>`, which the rules already allow). A profile counts as finished if it has that stamp, or (for accounts that finished before this update) a saved activity level, or a saved height and weight.
- **Signing in with an email marks onboarding done only if the saved profile is finished.** Someone who signed up and quit part way is taken back to onboarding (from its first step; answers already typed are not kept). A profile that cannot be read (offline) signs in as before.
- **The launch gate follows Firebase, not the saved token.** On open, the app waits for Firebase's first answer. If Firebase says nobody is signed in, whatever the phone kept (the saved token, every store and saved key) is cleared and the login screen opens. If Firebase has not answered after 10 seconds, the saved token decides, as before, so a slow start never logs anyone out. Firebase itself checks a saved session with its servers before it answers, so an account removed in the console arrives as "signed out".
- **While the app is open,** if Firebase signs the person out without them pressing Log Out, the same clearing happens and the login screen opens. Pressing Log Out yourself behaves as before.
- **Someone signed in whose phone is not marked as set up** (they quit onboarding, or the phone's saved state was cleared) is sent by the gate to onboarding if their saved profile is unfinished, and Home if it is finished.

**Order**

1. Paste the apply steps and the ship step. Wait for CI.
2. `cd expo && eas update --branch main --environment production --message "Build 10: age in sign-up, blanks stay blank, sign-in follows Firebase"`. Close the app completely and open it twice.
3. Do the checks below. Use throwaway accounts for all of them.

**Checks**

*Date of birth*

- [ ] Sign up with a new email. On About You, leave the date empty and tap Continue: it stays there and says "Enter your date of birth to continue." Type `12 April 1995`, then `1995-02-30`, then a date next year: each gets its own sentence. Typing again clears the sentence.
- [ ] Type `1995-04-12` and Continue: Body Metrics opens.
- [ ] **Under 13 (throwaway account).** Sign up, and on About You type a date 10 years ago. A screen says ZOWN HQ is for ages 13 and up and that the account was removed. In the Firebase console, Authentication, the user is gone, and so is `users/<uid>` in Firestore. Tap OK: the login screen. Logging in with that email and password now fails.
- [ ] Type the date of someone who turns 13 today: it goes on. Tomorrow's 13th birthday: it is refused as under 13.

*Blank height and weight*

- [ ] Sign up and leave height and weight empty all the way to the end. Choose Skip for now. In the console, `users/<uid>` has `heightCm: null`, `weightKg: null`, an `age`, and an `onboardedAt` time. It does not have 175 or 70.
- [ ] Open Nutrition. Instead of a ring, a card says "Add your height and weight" (or whichever is missing). Tap its button: Edit Profile opens. Enter them, save, go back to Nutrition: after a moment the ring shows a calorie target.
- [ ] Ask the Coach how many calories to eat. It asks for your height and weight, or says it needs them. It does not quote a plan built on 175 cm and 70 kg.
- [ ] Sign up another account and fill in height and weight: Nutrition shows a target without the card, as before.

*Resuming a half-finished sign-up*

- [ ] Sign up, go as far as Body Metrics, then force-quit the app. Open it again: it lands on onboarding, not Home.
- [ ] **Log out and back in.** With that same unfinished account, delete the app and install it again (or use the second phone), then log in with the email and password: it opens onboarding, not Home. Finish it: log out and log in once more, and this time it opens Home.

*Firebase ends a session*

- [ ] **Deleted account.** Sign in on the phone with a throwaway account that has finished onboarding. In the Firebase console, Authentication, delete that user. Force-quit the app and open it (with a connection): you land on the login screen, not Home. Logging in with that email fails.
- [ ] **Slow start.** Sign in on the phone, turn on airplane mode, force-quit the app and open it: you land on Home, not the login screen. Turn airplane mode off.
- [ ] A normal Log Out and log in still work, with no extra flicker. Settings → Delete Account on a throwaway account still ends on the login screen.

**If something goes wrong**

- **The under-13 screen says it could not remove the account.** `deleteMyAccount` only works for a login no more than 5 minutes old, and for a Sign in with Apple account it needs a fresh Apple confirmation, which this screen does not ask for. The person was signed out and the phone was cleared, but the account is still on the servers. Email privacy@zownhq.com asking for it to be removed, or delete it in the console (Authentication, then `users/<uid>`).
- **Someone lands on onboarding who has already finished it.** Their saved profile has none of the finished marks (no `onboardedAt`, no activity level, no height and weight together). Finishing onboarding again writes the stamp.
- **Someone lands on the login screen after a slow start with a connection.** The gate waited 10 seconds for Firebase and then went by the saved token, so this should not happen; if it does, send me what the screen showed and how long it took.

**Things this build does not do**

- **Sign in with Apple, Google and Meta still mark an existing account as set up without looking at its profile.** Only the email sign-in changed. A new account made with one of them goes through onboarding, with the same date of birth step.
- **The date of birth is checked but not saved.** The cloud profile keeps the age worked out at sign-up, as before; it does not move up on birthdays.
- **Accounts that finished the old onboarding keep the 175 cm and 70 kg that were saved for them.** There is no way to tell a made-up number from a typed one, so none are blanked.
- **The minimum age is 13 everywhere.** Whether a place needs a higher one (16 in parts of Europe, or parental consent) is a question for a lawyer; it is the one number in `lib/ageGate.js`.
- **A weight from a weight log or a body scan counts as a weight on file**, so the Nutrition card asks only for what is truly missing.
- **Onboarding answers are not kept when it is quit part way.** A resumed onboarding starts again from its first step.
- **No new rules, indexes or functions.** `onboardedAt` goes in the person's own `users/<uid>` document, which the rules already let them write.

## Locking the back end: Firebase settings from EAS, the sign-in token, the Instagram function and the mesh service (once: four stages, in this order)

Four stages, each with its own checks. Do not start a stage until the one before it passes. Between stages 2 and 3, anyone else on the build must have opened the app twice, because after stage 3 an app without stage 2 cannot import from Instagram.

**What changed**

- **Stage 1: Firebase settings come from EAS.** No code. The six `EXPO_PUBLIC_FIREBASE_*` variables are set in the EAS production environment, so an update carries the same API key and app id as the binary (the iOS ones in `eas.json`) instead of the web fallback written in `src/config/firebase.js`. The six unused third-party keys (Calorie, Places, Passio, RapidAPI, Spoonacular, TrailAPI) are deleted from it. Nothing in the app reads those six.
- **Stage 2: the app sends the person's sign-in token** with an Instagram recipe import (to `instagramEmbed`) and with a 3D body request (to the mesh service). The token is read only when a request goes to the network, so a mesh already saved on the phone still loads with none. Nothing refuses a missing token yet, so you will not see a difference in this stage.
- **Stage 3: `instagramEmbed` needs a good token.** A request without one is answered 401 ("Sign in to import from Instagram."), before the link is looked at. Each person may import 30 posts a day (429, "That is today's limit for importing from Instagram. Try again tomorrow."), counted in Firestore `aiUsage/<uid>_<day>` under `instagram`; the day ends at midnight Eastern. Only a link that passed the Instagram address check is counted, whether or not a caption is found. This deploy also fixes the import itself: Instagram now writes a post's caption, user name and picture a second time as a string inside the page's own data, with one more backslash in front of every quote mark and backslash, and the function looked only for the plain form, so it found "No caption was found for that post." on every post. `functions/src/instagramCaption.js` reads both forms. The page no longer has a `thumbnail_src`, so the recipe's picture is the post's own `display_url` (the first picture, for a post with several).
- **Stage 3b: the recipe import's AI step.** Found while checking stage 3 on a phone: the Instagram function worked (its log showed the caption was read), but the app then sends the caption to `postLLM` to turn it into a recipe, and the topic check there said "outside fitness and health" to the captions of recipe posts (`[postLLM] declined a request outside fitness and health` in its log), so no recipe came in and the app showed "Instagram Links Need a Little Help" with no reason. Build 11 did not cause it: the topic check dates from Oct 23. The import now asks with `kind: 'recipe'`. For that kind only, `postLLM` leaves the topic check out, keeps the scope rule in front of the request, counts it with the other AI helpers (`assist`: 5 a day on Free, 100 on Pro, 300 on Legend, as before), asks for the reply as JSON and sends back only a recipe read out of it (`functions/src/recipeReply.js`): a name, ingredients, steps and the other recipe fields, each cut to size, or `null`. It covers every import that reaches the AI: Instagram and TikTok captions, text pasted into "From Text", and pages with no recipe data of their own. Every other kind (Coach, Help, the meal photo scanner, the Today brief) is still checked as before. An app update from before this one keeps working: it still asks with `assist`.
- **Stage 4: the mesh service needs a good token** (`anny-service/token_guard.py`). A request to `/generate-mesh` without one is answered 401 before any work starts. `GET /health` stays open. The deploy keeps `--allow-unauthenticated`, because Cloud Run's own sign-in cannot read a Firebase token; the service checks it itself.
- **Not in this build: the Rook host.** The wearable functions keep the sandbox host (`api.rook-connect.review`) until Rook says which host and keys real accounts use.

**Stage 1: EAS and Firebase settings** (from `expo`, before the Build 11 paste files, so the update carries only the settings)

```
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN --value zown-3c512.firebaseapp.com --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_PROJECT_ID --value zown-3c512 --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET --value zown-3c512.firebasestorage.app --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID --value 431690627943 --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_API_KEY --value AIzaSyDf0HJWw1edlKDqJHF4pvjVuIZTsSGriy4 --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_FIREBASE_APP_ID --value 1:431690627943:ios:452de869042bbce299cdc2 --visibility plaintext
eas env:delete production --variable-name EXPO_PUBLIC_CALORIE_API_KEY
eas env:delete production --variable-name EXPO_PUBLIC_GOOGLE_PLACES_API_KEY
eas env:delete production --variable-name EXPO_PUBLIC_PASSIO_API_KEY
eas env:delete production --variable-name EXPO_PUBLIC_RAPIDAPI_KEY
eas env:delete production --variable-name EXPO_PUBLIC_SPOONACULAR_API_KEY
eas env:delete production --variable-name EXPO_PUBLIC_TRAILAPI_KEY
eas env:list production
eas update --branch main --environment production --message "Build 11 stage 1: Firebase settings come from EAS"
```

The first four values equal the fallback, so only the API key and the app id change what the app does. Before setting those two, check from the Codespace that the iOS key is accepted for the kind of request the app makes (the app talks to Firebase over plain web requests, and a key limited to "iOS apps" can be refused for those). Run this for both keys:

```
for KEY in AIzaSyDf0HJWw1edlKDqJHF4pvjVuIZTsSGriy4 AIzaSyBK867YDgtUxrY03-uf5qi5g3ZE_7gMJG8; do
  echo "=== ${KEY:0:12}"
  curl -s -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$KEY" -H 'Content-Type: application/json' -d '{"email":"nobody@example.invalid","password":"x","returnSecureToken":true}' | tr -d '\n' | head -c 220; echo
  curl -s -X POST "https://securetoken.googleapis.com/v1/token?key=$KEY" -d 'grant_type=refresh_token&refresh_token=x' | tr -d '\n' | head -c 220; echo
  curl -s "https://firestore.googleapis.com/v1/projects/zown-3c512/databases/(default)/documents/users?pageSize=1&key=$KEY" | tr -d '\n' | head -c 220; echo
done
```

A key that works answers `INVALID_LOGIN_CREDENTIALS` (or `EMAIL_NOT_FOUND`), `INVALID_REFRESH_TOKEN` and `Missing or insufficient permissions`. If any line says "blocked", do not set the API key and the app id. Also open both keys in the Google Cloud console (APIs & Services, Credentials) and read their Application restrictions and API restrictions; if API restrictions is on, the list needs Identity Toolkit API, Token Service API and Cloud Firestore API. `eas env:list production` must end with exactly eight names: the six `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and `EXPO_PUBLIC_RADAR_PUBLISHABLE_KEY`.

- [ ] The first lines of the publish output list those same eight variables, and no others.
- [ ] Close the app completely and open it twice. Do "Every update" at the top of this file.
- [ ] Log out and log in with a throwaway email account. Home loads that account's data.

**Stage 2: the app update**

1. Paste the apply steps and the ship step. Wait for CI.
2. `cd expo && eas update --branch main --environment production --message "Build 11 stage 2: the app sends its sign-in token"`. Close the app completely and open it twice.

- [ ] "Every update" at the top of this file.
- [ ] Recipes, import a recipe from an Instagram post whose caption holds the recipe. It comes in as before.
- [ ] Pro or Legend: Body Scan, open a scan's 3D body. It builds as before.

These two show only that nothing broke. The server does not check the token yet, so they cannot show that it is being sent; stages 3 and 4 do.

**Stage 3: the Instagram function** (once everyone has opened the stage 2 update twice)

Before the deploy, check that the new reader finds the caption on a real post. From the Codespace, with the part of a post's link after `/p/` or `/reel/` in place of `<code>` (a post that has a caption):

```
cd "$(git rev-parse --show-toplevel)/expo/functions"
curl -s -A 'Mozilla/5.0 (compatible; RecipeBot/1.0)' 'https://www.instagram.com/p/<code>/embed/captioned/' > /tmp/embed.html
NODE_NO_WARNINGS=1 node --input-type=module -e "import { readFileSync } from 'node:fs'; import { readEmbedPage } from './src/instagramCaption.js'; const out = readEmbedPage(readFileSync('/tmp/embed.html', 'utf8')); console.log(out.ok ? out : out.reason)"
```

It prints `{ ok: true, caption: '...', username: '...', thumbnail: '...' }` with the post's caption, the poster's user name and the address of the post's picture (`https://...`). A `thumbnail: null` does not stop the deploy (the recipe just comes in without a picture), but tell me. If it prints `no-caption-pattern`, do not deploy: send me what `grep -a -o 'edge_media_to_caption.\{0,200\}' /tmp/embed.html | head -1` prints. Then the deploy:

```
cd "$(git rev-parse --show-toplevel)/expo" && firebase deploy --only functions:instagramEmbed --project zown-3c512
```

- [ ] Firebase console, Functions: `instagramEmbed` has a new deploy time.
- [ ] From the Codespace, a request with no token is refused: this prints `{"error":"Sign in to import from Instagram."}`
      `curl -s -X POST https://us-central1-zown-3c512.cloudfunctions.net/instagramEmbed -H "Content-Type: application/json" -d '{"url":"https://www.instagram.com/p/abc/"}'`
- [ ] So is one with a made-up token, and the answer is the same words: add `-H "Authorization: Bearer nonsense"` to the line above.
- [ ] The Build 6 line that checked a non-Instagram link now prints the same sign-in sentence instead of "Send the link to an Instagram post.": the token is asked for first. A GET still prints `{"error":"Method not allowed"}`.
- [ ] On the phone, Recipes, import a recipe from an Instagram post. It comes in, with its caption. This is the check that matters: it shows the app is sending a token the function accepts and that the caption is read from Instagram's current page. If it now fails, tell me what the app showed: "Sign in to import from Instagram." means the token was refused, "No caption was found for that post." means the token was accepted and the page was not read.
- [ ] Firebase console, Firestore, `aiUsage`, the document `<your uid>_<today's date>` (the uid is under Authentication): `instagram` is the number of imports you did today. It goes up by one each time.
- [ ] You will not reach the limit of 30 by hand. If you ever do, the app shows the "today's limit" sentence.

**Stage 3b: the recipe import's AI step** (after stage 3; the order matters: the function first, then the app)

1. Paste the apply steps and the ship step. Wait for CI.
2. `cd expo && firebase deploy --only functions:postLLM --project zown-3c512`
3. `cd expo && eas update --branch main --environment production --message "Build 11 stage 3b: recipe import is not turned away by the topic check"`. Close the app completely and open it twice.

- [ ] Recipes, import `https://www.instagram.com/reel/De4X70ix-Ye/`. A recipe comes in: Fiesta Taco Potato Skillet, with its ingredients and steps. Save it.
- [ ] Import `https://www.instagram.com/p/DTvzyRZD9Gs/` (the photo post). A recipe comes in (the red Thai curry dumpling bake).
- [ ] Import, then From Text: paste a recipe's text. It comes in as well.
- [ ] Firebase console, Functions, `postLLM`, Logs: no "declined a request outside fitness and health" after these imports.
- [ ] The Coach still turns a clearly off-topic question away with the fitness sentence: ask it "Which stocks should I buy this year?" The topic check still runs on everything but recipe import.
- [ ] Firebase console, Firestore, `aiUsage`, your document for today: `assist` goes up by one for each recipe import. If you are on the Free plan, the sixth AI helper use of a day is refused, and the import then shows the same "Instagram Links Need a Little Help" box with no reason: wait for midnight Eastern.

**Stage 4: the mesh service** (from `anny-service`; the image build takes several minutes)

```
cd anny-service
gcloud run deploy anny-mesh-service --source . --region us-central1 --project zown-3c512 --allow-unauthenticated --memory 4Gi --cpu 2 --timeout 600 --max-instances 3
```

- [ ] The command finishes and prints the service URL, still `https://anny-mesh-service-431690627943.us-central1.run.app`.
- [ ] `curl -s https://anny-mesh-service-431690627943.us-central1.run.app/health` prints `{"status":"ok"}`. The first request after a deploy starts a new copy, so allow a minute or two.
- [ ] A request with no token is refused: this prints `HTTP/2 401` and `{"detail":"Sign in to build the 3D body."}`
      `curl -s -i -X POST https://anny-mesh-service-431690627943.us-central1.run.app/generate-mesh -H "Content-Type: application/json" -d '{"height_cm":178,"weight_kg":95,"gender":"male","body_fat_percent":22}'`
- [ ] Pro or Legend, on the phone: Settings, Clear Cache (a mesh already saved on the phone never reaches the service), then Body Scan and open a scan's 3D body. It builds (the first one after a quiet spell takes a minute or two).
- [ ] Google Cloud console, Cloud Run, `anny-mesh-service`, Logs: there is a `POST /generate-mesh` with status 200 from that. This is the check that shows the token reached the service. If the log shows a 401 and the app showed the plain mannequin instead of the 3D body, the app's token was refused. The service writes the reason (never the token) to its log as "Refused a sign-in token"; send me that line. A 401 with no such line means Cloud Run itself turned the request away; tell me that too.

**If something goes wrong**

- Stage 1 or 2: `eas update:list --branch main --limit 10`, then `eas update:republish --group <last good group> --message "Roll back to ..."`. The Build 10 group is `f26bf6e4-ac19-43c3-b3bb-14ed83fed1dd`.
- Stage 3: check out the commit before Build 11 and run `firebase deploy --only functions:instagramEmbed --project zown-3c512`.
- Stage 3b: check out the commit before it (`832ebce`) and run `firebase deploy --only functions:postLLM --project zown-3c512`, and republish the stage 2 update group (`eas update:republish --group 995d41b4-e180-467d-985f-6b6e2544c096`). The recipe import then asks as before.
- Stage 4: `gcloud run revisions list --service anny-mesh-service --region us-central1 --project zown-3c512`, then `gcloud run services update-traffic anny-mesh-service --region us-central1 --project zown-3c512 --to-revisions <previous revision>=100`.
- Nothing from a stage undoes data the stage's version wrote. The only data these stages write is the `instagram` count in `aiUsage`, which does no harm if left.

## Spoken labels on the buttons that are only a picture (once, on the first update with them)

An app update only: no rules, no functions, no new build. Nothing looks different to someone who is not using a screen reader.

**What changed**

A button that is only an icon has no words, so VoiceOver (iPhone) and TalkBack (Android) read it as just "button". Four screens now give each of their icon-only buttons a role (button) and a label that says what it does: 30 buttons get a label, and the 2 that already had one on Social ("Report or block" and "Comment options") get the role. The label follows the screen where the button changes.

- **Sign-up** (`app/auth/register.jsx`): Back; the eye on the password, which says "Show password" and then "Hide password"; the eye on the confirmation, which says "Show confirm password" and then "Hide confirm password".
- **Onboarding** (`app/onboarding.jsx`): Back, on every step after the first.
- **The workout** (`app/workout/active.jsx`):
  - the top left arrow says "Back" and, after a pause, "Asks whether to save your progress", because it opens the Save Progress box and does not leave at once;
  - the three dots say "Workout menu";
  - the corner of the demo says "Full screen demo", and its close button in the full screen view says "Close full screen demo";
  - the control pill says "Previous exercise" on the left and "Next exercise" on the right, and the middle button says what it will do right now: "Start timer", "Pause timer", "Next exercise" once the exercise is done, and "Finish workout" on the last one (`lib/centerButtonLabel.js`);
  - the music sheet (only once Spotify or Apple Music is connected) says "Search for a song", "Previous song", "Play music" or "Pause music", and "Next song".
- **Social** (`app/social.jsx`):
  - at the top, "Messages" and "New post";
  - on each post, "Like" (then "Unlike") with the number of likes read after it, "Comments" with the number (or "Off"), "Share" with the number, and the three dots, which say "Post options" on your own post and "Report or block" on anyone else's. A number that the author has hidden is not read;
  - in the search box, "Clear search" once something is typed, and on a person in the results the small follow icon says "Follow options for" and their name;
  - on the Leaderboard tab and in the Duels tab's list of people you follow, the lightning bolt says "Challenge" and the person's name "to a duel";
  - in the sheets, "Close comments" and "Send comment" (dimmed until something is typed), "Comment options", "Close editor", "Close insights" and "Close challenge".

**Order**

1. Paste the apply steps and the ship step. Wait for CI.
2. `cd expo && eas update --branch main --environment production --message "Build 12: spoken labels on the icon buttons"`. Close the app completely and open it twice.
3. Turn on the screen reader: iPhone, Settings, Accessibility, VoiceOver (or Accessibility Shortcut, to switch it on and off with the side button); Android, Settings, Accessibility, TalkBack. With VoiceOver, one finger swipes right to the next item and left to the one before, and a double tap anywhere presses the item it is on. Use a throwaway account for the sign-up checks.

**Checks**

*Sign-up*

- [ ] Log out and tap Sign Up. Swipe to the top left: "Back, button". Swipe on through the form to the eye at the end of Password: "Show password, button". Double tap: the password can now be read, and the same spot now says "Hide password". The eye at the end of Confirm Password says "Show confirm password" on its own, and does not change the Password box.
- [ ] Fill in the first screen and Continue. On every screen after it the top left is "Back, button", and it goes back one step.

*Onboarding*

- [ ] Sign up and tap Get Started. On About You the top left says "Back, button" and goes back to the first screen. On the first screen there is no Back.

*A workout set*

- [ ] Start a workout. The top left says "Back, button" and then "Asks whether to save your progress". The next one says "Workout menu, button". Open it: Music, Pause Workout and Exit Workout are read one at a time. (If VoiceOver reads the whole menu as one item, or cannot reach the options one by one, see "If something goes wrong".)
- [ ] The corner of the demo says "Full screen demo, button" (dimmed if there is no demo picture). Open it: "Close full screen demo, button", and it closes.
- [ ] Along the bottom: "Previous exercise" (dimmed on the first exercise), then "Start timer" or "Pause timer", then "Next exercise". Press the middle button: it flips between "Pause timer" and "Start timer". Let an exercise finish: the middle button says "Next exercise". On the last exercise, once it finishes, it says "Finish workout".
- [ ] Easy, OK and Hard, and the Next Moves cards, are read by their words, as before.
- [ ] With Spotify or Apple Music connected: open Music from the three dots. The four buttons say "Search for a song", "Previous song", "Play music" (or "Pause music" while it plays) and "Next song". Without a music service connected, the sheet says Connect Music and the button says Connect, as before.

*Social*

- [ ] At the top of Social: "Messages, button" and "New post, button". On a post by someone else: "Like, 3, button" (the number is that post's likes), "Comments, 1, button", "Share, 0, button", "Report or block, button". Double tap Like: it now says "Unlike" with one more.
- [ ] On your own post the three dots say "Post options, button". On a post with comments turned off, "Comments, Off" is dimmed. On a post whose like count is hidden, Like is read with no number.
- [ ] Type a name in the search box: "Clear search, button" appears and clears it. On a person in the results, the small follow icon says "Follow options for" and their name. The row itself still reads the name.
- [ ] Open the comments on a post: "Close comments, button" and "Send comment, button" (dimmed until something is typed). Another person's comment has "Comment options, button".
- [ ] On the Leaderboard tab, each other person's lightning bolt says "Challenge" and their name "to a duel". On the Duels tab, under "Challenge someone you follow", the lightning bolt says the same. Open one: "Close challenge, button".
- [ ] Nothing looks any different to someone who does not use a screen reader. Turn VoiceOver off and take a quick look at the same screens.

**If something goes wrong**

- **A button still says only "button".** Send me the screen and which button it was. The check that finds an icon-only button without a label (`__tests__/iconButtonLabels.test.js`) only knows the four screens above, so a button on any other screen is not covered.
- **The three-dot menu, the music sheet or the post menu is read as one item, or its buttons cannot be reached one by one.** Each of these sits on a full-screen button that closes it when tapped, and on an iPhone a button can group what is inside it into one item. That is a different problem from the labels, and this build does not change it; tell me which sheet it was, and it is a separate fix.
- **A label is wrong or hard to say.** The labels are plain text in each screen; the middle button's wording is in `lib/centerButtonLabel.js`. Tell me what it should say.
- **Roll back:** `eas update:list --branch main --limit 10`, then `eas update:republish --group 92239470-e5d3-41f4-892f-2d510e9722f8 --message "Roll back to Build 11"`. That is the Build 11 recipe import update. There is nothing else to undo.

**Things this build does not do**

- **It labels the buttons that are only a picture, nothing else.** A button with words (Continue, Easy, Join, Accept, Save) was already read by its words, and is not touched. A card or pill that is picked (a goal, an activity level, a day of the week) is read by its name but is not yet announced as selected or not. That, and every other screen in the app, is later work.
- **Only the four screens.** The rest of the app has the labels it had before (116 of 719 tap handlers before this build).
- **No change to what the screen looks like or what a button does.** The numbers read after Like, Comments and Share are the ones already shown.
- **Nothing is checked by a machine for what VoiceOver actually says.** The tests check that every icon-only button on the four screens has a role and a label, and that the labels that change (Like and Unlike, Show and Hide password, the middle workout button) change. What is said out loud is what this list is for.

## Dead code cleared out, the fake sign-in stubs gone, and the bottom bar kept in a list (once, on the first update with it)

An app update, plus changes to the workflow files in `.github/workflows`. No rules, no functions, no new build. Nothing should look different on the phone: this build removes things nothing used, and the checks below are there to prove it.

**What changed**

- **50 files nothing used were deleted (6,837 lines).** Five screens that nothing in the app opened: Badges, the XP dashboard, and the three that only redirected somewhere else (Messaging to Messages, Create Workout to Quick Workout, Running program by id to the run). The leftover server folder (`backend`, a Hono and tRPC server that the app never called) and the six packages that only it used. Seven unused cards and bars (Achievement, Badge, BadgeItem, Input, ProgressBar, StatCard, WorkoutCard) and the ten files of an unused component set (ui-kit). Two unused constants files (subscription plans, typography), one unused hook, three unused services (audio player, Nutritionix, voice commands), the six unused hooks in `src/hooks`, the unused navigation, types, remote-config and date helpers in `src`, the three files in the top-level types folder, and four unused performance helpers in `utils`. The Shop screens, the Shop store and the Shopify service stay for a future Shopify connection.
- **The two sign-in stubs are deleted** (`services/authService.js`). `verifyMFA`, which accepted the code 123456 and was called by nothing, and the offline sessions that signed anyone in with any email and password when Firebase was not set up. Without Firebase, Sign In now says "Sign-in is not available right now. Please try again later." and Sign Up says "Creating an account is not available right now. Please try again later." Nothing is stored. With Firebase set up (the app you are holding) nothing changes.
- **The root layout was tidied** (`app/_layout.jsx`): five names nothing used, a branch that could never run (an onboarded person on the start screen, which the code above it had already returned from), and the four entries for the deleted screens are gone.
- **The 1,230-character condition that hides the bottom bar is now a list** (`lib/bottomNavigationRoutes.js`): the paths where it is hidden, one per line, grouped. To hide the bar on a new screen, add its path there. The bar is hidden and shown on exactly the same screens as before; `__tests__/bottomNavigationRoutes.test.js` keeps the old condition word for word and compares the two on every screen in the app and on the paths on either side of each rule.
- **The Spotify screen says "Loading…"** with a real ellipsis while the playlists come in (`app/spotify-integration.jsx`); it had junk characters after the word.
- **Workflows:** EAS Build and Submit starts on iOS, the only platform `eas.json` submits. bun is pinned to 1.4.4 in every workflow that installs it, and eas-cli to 27.4.1 in every workflow that runs it, so a new release of either cannot break a build on its own. The preview workflow no longer triggers on the old light-theme branches (it runs for pull requests into main).

**Order**

1. Paste the apply steps and the ship step. Wait for CI (it installs from the shorter `bun.lock` and runs the whole suite).
2. `cd expo && eas update --branch main --environment production --message "Build 13: dead code, sign-in stubs and workflow tidy-up"`. Close the app completely and open it twice.
3. The workflow changes take effect on their own, as soon as they are on main.

**Checks**

*The bottom bar is there on these screens*

- [ ] Home, then every tab on the bar in turn (Workouts, Running, Nutrition, Health, Shop, Profile, Community, Analytics, and the others the bar offers as you move between areas). The bar is at the bottom of each, with the right tab lit, as before. Also Recipes, Calendar, the Leaderboard, and the running programs list.
- [ ] Onboarding, on a throwaway account: the bar behaves as it did on the last update (this build did not change it).

*The bottom bar is hidden on these screens*

- [ ] Log out. The start screen, Log In, Sign Up and Forgot Password have no bar.
- [ ] Start a workout from Workouts: no bar on the active workout, and none on the screen that follows when you finish it. No bar on Quick Workout either.
- [ ] Profile has the bar. Open Settings, Edit Profile, Help, Licenses, Terms, Privacy Policy, Blocked people, Notifications, Workout History and Calorie History from it: none of them has the bar.
- [ ] Messages and a message thread, the Coach, and the plans (paywall) screen: no bar.
- [ ] Shop has the bar. Open a product: no bar.
- [ ] Running: the active run, a race, a journey and a hike have no bar.
- [ ] Body Scan and the food scanners (Scan food, Scan barcode): no bar.

*Signing in still works*

- [ ] Sign in with your real account and a right password: you arrive on Home as usual. Sign in with a wrong password: "Invalid email or password", and you stay on Log In.

*The Spotify screen (only if you connect Spotify)*

- [ ] While the playlists come in the screen says "Loading…" with three dots in one character, not strange letters after the word.

*On GitHub*

- [ ] Actions, then EAS Build and Submit, then Run workflow (do not run it): the platform box starts on ios.

**If something goes wrong**

- **The bar shows where it was hidden, or is hidden where it was shown.** Tell me the screen. The comparison with the old condition covers every screen in the app, so it would be a screen added after this build, or a path that opens in a way the test does not know; the fix is one line in `lib/bottomNavigationRoutes.js`.
- **A screen is blank or the app closes on opening one.** Tell me which. A file that something still used would have been caught by the tests, the lint and a full build of the app (done before this build), so it is unlikely; if it happens, roll back and send me the screen.
- **Sign In says "not available right now" on the real app.** That means Firebase did not start on the phone, which the old code would have hidden behind a fake session. Tell me; do not retry for long.
- **A build fails on bun or eas-cli.** The pinned versions are the ones that were newest when the last run went green. If a different version is needed, it is one number to change in the workflow files, in every file at once (`__tests__/workflowVersions.test.js` holds them together).
- **Roll back:** `eas update:list --branch main --limit 10`, then `eas update:republish --group 516f23bd-9e12-428d-b451-f9a5ed901ffe --message "Roll back to Build 12"`. That is the Build 12 spoken labels update. The workflow files are separate: revert the commit if a build needs the old ones.

**Things this build does not do**

- **It deletes the 50 files the audit listed and nothing else.** 23 more files are not used by the app either (the mesh export helper, the Rigging service, the privacy page text, the older copies of the stores, services and components in `src`, and a performance constants file) but were not on the audit's list, so they stay. Six of them are used by a test only. The Shopify service and its two sample-data files also look unused; they stay on purpose, for a future Shopify connection. One more, `services/appleMusicService.android.js`, looks unused to a script but is loaded on Android.
- **The audit said "three performance helpers"; there were four unused ones in `utils`.** All four are gone. The fifth file there is used.
- **The unused store `store/analyticsStore.js` stays**, because logging out now uses it.
- **The Licenses screen still lists the packages that were removed** (tRPC, Superjson, Hono). It is a list of thanks, not of what is installed; changing it is a separate edit.
- **The bottom bar's own code still mentions the Badges screen.** It only lights a tab, and harms nothing.
- **A Firestore index stays** that only a deleted hook used (the coach recommendations by user and date). Dropping an index is a deploy, so it waits for a time when one is going out anyway.
- **The EAS build workflows still run `npm install --legacy-peer-deps`.** A test holds that one on purpose (ajv).
- **The preview workflow still installs the newest `expo` command line (`expo-version: latest`).** Only bun and eas-cli were on the list to pin.
- **bun and eas-cli were pinned to the versions that were newest the day of the last green run** (bun 1.4.4, eas-cli 27.4.1, from the npm release dates), not read from that run's log. The first green run with the pins is the proof they work; if the old log shows other numbers, tell me and I will change them (one number, in every workflow file).

## Faster busy screens, and limits on the numbers of a saved workout (once: the update first, then the rules)

Two changes, and the order matters a little. **The app update goes first**, and you try Home and the active workout on it. **Then the rules go out**, and you save a long workout and check it landed. The two do not depend on each other (the new limits are far above anything the app writes), but if the update turns out wrong you want to find that out before there is a second thing to roll back.

**What changed**

- **Home and the active workout draw themselves less often.** Both screens used to read whole stores (`const { x } = useSomeStore();`), so any change in a store, however small, drew the whole screen and every widget on it again. A loading flag flipping when you pull to refresh did it, and so did a set landing in the workout history. They now ask each store for just the pieces they show, so a change in something they do not show draws nothing, and a change in something they do show still updates them. The tests count the redraws: Home was drawn again for each of seven kinds of unrelated change and 8 times through one pull to refresh, and now 0; the active workout was drawn again for each of five, and 20 times through twenty music polls, and now 0.
- **The music hook the active workout reads through (`store/useActiveMusicPlayer.js`) did the same.** While Spotify plays, its store is written to on every poll (the song, how far into it), and the hook read the whole store, so the active workout, the Home music widget and the run screen were drawn again at each poll. It now reads only the song's name, artist and picture, whether it is playing, the queue and the controls. This is the one change outside the two screens, because the active workout read the stores through it.
- **The exercises still to come on the active workout ("Next Moves") are a list that draws the cards near the screen**, not all of them at once. A long workout has many. Tapping a card still jumps to that exercise.
- **Limits on a saved workout in `firestore.rules`:** calories up to 15,000, duration up to 24 hours (86,400 seconds), distance up to 1,000 km. A number that is left out is fine; one that is there has to be a number inside its limit. You confirmed these. A workout of exactly 24 hours at the app's own estimate of 0.15 calories a second is 12,960 calories, inside the limits. **The app does not stop its timer at 24 hours**, though: a workout left running for more than a day and then finished is saved with its real length and the database refuses it (see below).
- **A finished workout can no longer be edited.** One saved part way through (Save and Exit) can be, within the same limits, but it cannot be turned into a finished one: that is only set when the workout is saved. The app never edits a saved workout, so nothing in the app is affected; this is for anyone writing to the database directly.

**Order**

1. Paste the apply steps and the ship step. When the Codespace has Java and the Firebase tools, the ship step also runs the new rules tests (`npm run test:rules`) before it pushes, so a mistake in the rules stops there; if it does not have them it says so and skips that step. Wait for CI. **The `Firestore rules` job in CI is the one that always runs those tests**, and they could not be run on the machine this was built on. If it is red, do not deploy the rules; send me the failure.
2. `cd expo && eas update` (the same command as before). Close the app completely and open it twice.
3. Do the "after the update" checks below.
4. Deploy the rules, from `expo`:

```
cd expo && firebase deploy --only firestore:rules --project zown-3c512
```

The deploy compiles the rules before it uploads anything; if it prints an error, nothing was deployed.

5. Do the "after the rules" checks.

**Checks**

*After the update (before the rules)*

- [ ] **Home, does it feel smoother?** Open Home, scroll to the bottom and back, pull down to refresh, open and close a few cards. Tell me "smoother", "the same" or "worse", and where (opening, scrolling, the refresh). I counted redraws, not frames, so this is the real measurement.
- [ ] Home still moves with what you do. Add a glass of water with +250ml: the Hydration number goes up. Open Total Daily XP, Steps and Calories: each opens in place and takes the full width, as before. Turn a widget off in Edit Home Screen and back on: it goes and comes back.
- [ ] **The active workout, does it feel smoother?** Start a workout with several exercises. Log a set, tap Next, skip back. Same three answers as above.
- [ ] Next Moves, on a workout with many exercises (use one with ten or more): the cards slide sideways, they all show up as you slide, and tapping the third one jumps to the third exercise after this one.
- [ ] Only if you have Spotify or Apple Music connected: play a song, start a workout and let a few songs go by. The screen does not stutter, the song name and the play/pause button in the music panel are right, and skipping a song updates them. The Home music widget also still follows the song.

*After the rules*

- [ ] **A long workout saves.** Record a workout of an hour or more (or one with twenty exercises, leaving it open for a while), and finish it. On the next screen the numbers look right. Close the app completely and open it: the workout is in Workout History with its time and calories. It is there because it came from the server, which is what the rules just held to their limits.
- [ ] **Save and Exit saves.** Start another workout, finish one exercise, and use Save and Exit. Close the app completely and open it: it is in Workout History as a part-way workout.
- [ ] **A run saves.** Record a short run (or import one) and finish it: it shows in the Running Log. The limits are on the `workouts` collection, not on runs, so this only checks that nothing else broke.
- [ ] Firebase console, Firestore, `workouts`: the long workout's document has `duration` in seconds, `caloriesBurned`, and `completed: true`; the Save and Exit one has `completed: false`.

**If something goes wrong**

- **A workout you finished is not in History after you close and reopen the app.** The database refused it, and the app kept it on the phone only until the next load. The usual reason would be a workout left running for more than 24 hours before it was finished, since the app does not stop the timer. Tell me its length and calories. The three limits are in one place in `firestore.rules` (the `withinLimits` function under `match /workouts`); raising one is a one-number change and a rules deploy. To go back to the old rules at once: `git show ec69dfb:expo/firestore.rules > firestore.rules`, then the deploy command above.
- **Home or the active workout looks wrong, or something on it stops updating.** Tell me which screen and which number or button. Roll back the app: `eas update:list --branch main --limit 10`, then `eas update:republish --group a8b3726a-64bb-4205-966d-99b62c7b0045 --message "Roll back to Build 13"`. That is the Build 13 update. The rules are separate and stay as they are.
- **Next Moves shows only a few cards and stops.** Slide it a little; the rest should appear. If a card is missing after sliding, tell me how many exercises the workout has.

**Things this build does not do**

- **Home is still one scrolling page, not a virtualized list.** Its long part is a grid of 18 cards that sit side by side, where the card you open takes the full width and pushes the others down, and a list laid out in columns cannot do that. The five sections under the grid are too few for a list to save anything. If Home still janks after the selectors, the next step is the widgets themselves (each reads its own stores whole), not the list.
- **The set rows on the active workout are not virtualized either.** They are as many as the sets of one exercise, and they are boxes you type in; a list would throw away what you typed when a row scrolled out of view.
- **The rest of the app still reads stores whole**, about 170 places in 74 files. Only Home, the active workout and the music hook changed. The rest follows only if you see jank on a screen.
- **Nothing here measured frame rates.** The tests count how many times the code redraws; whether that feels faster is your answer to the checks above.
- **The app does not hold a workout to 24 hours before it saves.** The timer runs on the clock from when the workout started, so one finished more than a day later is saved with that length and refused by the database. A two-line clamp in `app/workout/active.jsx` would record 24 hours instead; it was left out because it changes what is saved, which this build was not asked to do. Say if you want it.
- **The numbers are not checked on the server yet** (`onWorkoutComplete` in `functions/src/index.js`). That waits until there are prizes.
- **The limits cover calories, duration and distance only.** The XP a workout carries is not limited here; XP is decided by the server from the claims (`functions/src/xpLedger.js`).
- **A person can still delete their own workout**, as before.
- **The rules tests run in CI and in the Codespace, not in the app's normal tests** (they need the Firestore emulator). `rules-tests/workouts.test.js` has them: just inside and just outside each limit, the owner, another person and a visitor, and the edit lock.

## A plain white launch screen (once: a new build, then an update on top of it)

Needs a new native build, not only `eas update`: the launch screen is drawn by the phone before any of the app's code has loaded, so it can
only change with a build. This change also moves the app version from 1.0.0 to 1.0.1 (`app.json`). The updates follow the app version
(`runtimeVersion` is `{ "policy": "appVersion" }`), so an update published after this change reaches the new build and not the builds made
before it. That is on purpose: a phone with the old black launch screen would otherwise get the new white blank screen by update and show black,
then white, then Home.

```
cd expo
eas build --platform ios --profile production
eas submit --platform ios --latest
```

`eas submit` asks you to sign in to Apple in the terminal. When the build has reached TestFlight (a few minutes after the submit), install it on
the phone. Then, with the update (`eas update --branch main --environment production`, after CI is green) published, close the app completely
and open it twice.

What was wrong: on a phone where the app was signed in and then closed completely, the next opening showed the black launch screen with the
white Z mark on it for a moment before Home. `app.json` ("splash") held that picture, black with the Z on it, and `app/index.jsx` held the same
black for the blank screen after it, while Home and everything else is white.

What changed: `app.json` "splash" is white with a picture that cannot be seen (`assets/branding/zown-launch-blank.png`, every pixel fully
transparent), and `LAUNCH_BACKGROUND` in `app/index.jsx` is `#FFFFFF`. `__tests__/launchScreenColour.test.js` keeps the two, the glitch splash
and the screens behind it the same white, and keeps the picture empty. The version line on Profile and in Settings reads the build's version (`lib/appVersionLabel.js`) instead of a typed-in
"v1.0.0", so it says 1.0.1 on the new build.

- [ ] On the new build, close the app completely while signed in, then open it: white from the first frame, then Home. No black, no Z mark,
      no square, no flash of any other colour. Do this five times, once straight after closing it and once after waiting a minute.
- [ ] Signed out (Settings, Log Out, close the app completely): white from the first frame, then the black ZOWN glitches in on white, as in
      "Launch splash" above. Nothing black or logo-shaped before it.
- [ ] Open the app from the Home Screen icon while it is already running in the background: it comes up as it was (no launch screen involved).
- [ ] Settings, About, App Version, and the line at the very bottom of Profile: both say "ZOWN HQ v1.0.1" (they used to be typed in by hand and said
      v1.0.0; they now read the version from the build).
- [ ] Android, only if you run a build there: the launch screen is white too (the same picture and colour are used for both phones).

**If something goes wrong**

- **A black or logo-shaped frame still shows on the first launch after installing.** Check the build number in TestFlight: it should be the newest one,
  and the phone's app should say 1.0.1. The phone may also hold on to the last launch screen it drew for a few openings after an install; restart the phone and
  try again, and tell me if it is still there.
- **The build fails with a launch-screen (storyboard) error.** Send me the last 40 lines of the build log. The old black launch screen is still in the
  builds you have, so nothing is lost; this change can be taken out and rebuilt.
- **The app stops getting updates.** It is on a build made before 1.0.1. Install the new one from TestFlight. To check: `eas update:list --branch main --limit 5`
  shows the runtime version of the newest update; it should be 1.0.1, and the build has to say the same.
- **Going back.** `git revert` the commit, rebuild and resubmit. Do not publish an update to the old builds from the new code: put `app.json` back to
  1.0.0 first.

**Things this does not do**

- **It does not change a build you already have.** The old launch screen stays in those until the new build replaces them.
- **It does not change the app icon, the glitch splash or Home.**
- **It does not make the app open faster.** The launch screen shows for as long as the app takes to load, as before; it is only white now.

## Try-on runtime test (alpha, Build 16)

JavaScript and one picture only: no rules, no functions and **no new build**. The phone pieces it uses (3D drawing, file storage, SHA-256) are
already inside TestFlight build 24 (app version 1.0.1). After CI is green, `eas update --branch main --environment production` (from inside `expo/`),
then close the app completely and open it twice.

What it is: a test screen, Settings, About, **Try-On Runtime Test**, that times on the phone what the real 3D try-on will have to do. It uses a
made-up garment (a plain tube with the same sizes as the real Men's 7in Shorts, M: 17,004 points, about 34,000 triangles, 16 "shape changes") and a made-up
2048 x 2048 picture. No product file, no model and no pattern file is in the app or in the repo, which is public. Nothing about you leaves the phone.

It measures: a blend of the garment to a new body (with 8, 16 and 32 shape changes), the surface directions after a blend, saving a 3 MB pack to the
phone and reading it back (read, make usable, check the SHA-256), opening two 2048 x 2048 pictures, the first frame, 3 seconds of turning (frames a
second), and ten swaps to different bodies (blend, directions, upload and draw). The report puts each number beside its target and says OVER TARGET when it
is over. The targets are the plan's, not results: blend at most 60 ms, surface directions at most 40 ms, a saved pack readable in at most 500 ms, both
pictures in at most 1,000 ms, the first frame in at most 500 ms, at least 45 frames a second while turning, and the slow one frame in twenty at most 30 ms.

- [ ] Settings, About: a row "Try-On Runtime Test" under "Test Crash Reporting". Tap it: the screen opens with no bottom bar.
- [ ] Tap **Run test**. A status line counts through the steps, a grey box shows the garment turning for about 3 seconds, then the report appears
      (a few seconds in all). The app does not close or freeze.
- [ ] Tap **Share results** and send them to me (Messages or Mail), with which iPhone it is. A screenshot of the report is fine too.
- [ ] Run it a second time straight away: the numbers should be about the same (the first run after opening the app is allowed to be slower).
- [ ] Tap **Run test with my body scan**: your latest 3D body appears in the box with the garment beside it (not fitted), and the report says
      "BODY SCAN IN THE SCENE: added". If the body is not already on the phone this asks the same mesh service the Body Scan screen uses, so it can
      take up to a minute on a cold start. Note whether the turning rate (frames a second) is lower than without the body.
- [ ] Close the screen part way through a run (tap back while the garment is turning): the app stays open and Settings is normal.
- [ ] Open Body Scan afterwards and look at a scan: it still draws and turns as before.

**What I need back**

The shared report from each of the two runs, which iPhone it was, and whether the box looked smooth or jerky while the garment turned (the numbers say
the same, but your eyes are the better check). Memory in use is the one thing the phone does not let an app read, so watch for the app being closed by
the phone, or the box going blank, during the run with the body.

**If something goes wrong**

- **The status line stops on "Opening two 2048 x 2048 pictures...".** The picture could not be opened by the graphics layer. Send me what the screen
  shows after about 30 seconds and the phone's iOS version.
- **The report says "GRAPHICS: failed".** The no-graphics numbers above it still count. Send the whole report.
- **The report says "PACK FROM STORAGE: skipped".** The phone's storage module could not be opened or written; send the reason shown.
- **The app closes during a run.** Open it again and tell me whether it was the plain run or the run with the body. A close is itself a result: it means
  the phone ran out of room.
- **Going back.** `git revert` the commit and `eas update` again. Nothing else in the app depends on this screen.

**Things this does not do**

- **It does not fit a garment to a body.** The garment is a stand-in tube drawn next to the body; whether a real garment drapes true on a body is checked
  on a computer, with real simulations, before any garment reaches the phone.
- **It does not read memory.** The picture memory shown is worked out from the pictures' sizes (about 45 MB for two 2048 x 2048 pictures, against about
  179 MB for the real shorts' two 4096 x 4096 pictures), not read from the phone.
- **It adds nothing for anyone who does not open it.** The row sits in Settings, About, beside the existing test rows.

## Try-on on your own body (once: the rule, then the files, then the update)

JavaScript only: **no new build.** Three steps, in this order, because the Try-On screen needs the files to be there before it can show a garment:

```
cd expo
firebase deploy --only storage
```

Then upload the garment files to the private bucket (the two zips from me: unzip both into one folder, upload the folder `tryon-packs` to the top of
the bucket; the exact steps and the list of what should be there are in `docs/TRYON_PACKS.md`, "Putting them in place"). Check that Storage shows
`tryon-packs/v1/` with `manifest.json`, `men/` and `women/` (30 files). Last, after CI is green:

```
eas update --branch main --environment production
```

Then close the app completely and open it twice.

What it is: the **Digital Try-On** banner at the top of the Shop tab used to say "Coming soon" and could not be tapped. It is now a button that opens the Try-On. It now takes your latest 3D body scan, picks a size for you, and shows a garment fitted to
your body, which you can turn with your finger. The garment files (about 1 to 2.5 MB each) come down from private storage the first time and are kept on
the phone. The fitting is done on the phone, and Try-On itself downloads only the garment files; your 3D body is the one Body Scan builds (kept on the phone once made, requested from the mesh service the first time). There are four garments: Men's Shorts and Men's Sweatpants (for a scan
made as male), Women's Sports Bra and Women's Cami (for a scan made as female). The garment is drawn in one colour; fabric pictures are not part of
this yet.

- [ ] Shop tab, tap the Digital Try-On banner (it says "See how gear fits your 3D body" and "Try it on"; nothing else on the Shop tab is tappable), with no body scan on the account: "Take a body scan first", and the button opens the scan screen. Nothing else is on the screen.
- [ ] With a body scan: your 3D body appears, and the garment buttons for your group (two of them). Under them is "Size (best fit for you: M)" (or
      another size) with the size buttons, the recommended one outlined.
- [ ] The first time, the screen says "Getting the M garment...", then "Fitting it to your body...", then "Keeping it off the skin...", and the garment
      appears on the body. Under it a line says "Fitted in X s (first time: the garment was downloaded)". **Write down X.** The target is under 15 seconds
      with a download and a few seconds without.
- [ ] Turn the body with one finger: body and garment turn together, and the garment does not slide off or sink into the skin anywhere you can see.
- [ ] Tap a different size: the garment changes in a few seconds and a line says how it fits ("Expected to fit you well.", "Should fit, though it may
      feel a little tight or loose in places.", "Likely to feel tight on you. Try the next size up.", "Likely to feel loose on you. Try the next size
      down." or "Your measurements are outside what this garment was tested on..."). The sizes well below and well above yours should read tight or loose.
- [ ] Tap the other garment, then come back to the first: it comes back faster (nothing downloaded: the line no longer says "first time").
- [ ] Turn on Airplane Mode and open Try-On again, then a garment you already tried: it still fits with no network. A garment you never opened says
      "Connect to the internet and try again."
- [ ] Turn Airplane Mode off and tap Try Again: it works.
- [ ] Look at the garment where it touches your body: between the thighs (shorts, sweatpants) or between the breasts (bra, cami), and at the waist.
      A small crease or a wrinkle is expected in a size that does not suit you; a sharp spike or a hole is not.
- [ ] Go back to the Shop tab and open the Digital Try-On banner again: the screen opens and works as before. Do this three times in a row: the app does not slow down or close.

**What I need back**

For each of the four garments: the "Fitted in X s" number from the first run and from a later one, which iPhone it is, the size it recommended, and
the line about how it fits. A screenshot of each is fine. Say too whether any garment looked wrong on your body (inside the skin, a spike, floating away).
The garments were checked on made-up bodies on a computer; **yours is the first scan from the real body service they have met**, so this is the check
that tells us whether the sizes and the fit hold up on it. Memory is the one thing the phone does not let an app read: watch for the app being closed or
the picture going blank.

**If something goes wrong**

- **"Try-On garments are not available yet."** The files are not in Storage at `tryon-packs/v1/`, the storage rule has not been deployed, or you are
  signed out. Check the Storage listing first, then `firebase deploy --only storage`.
- **"A garment file did not download correctly."** One file does not match the list in `manifest.json` (an upload cut short). Tap Try Again; if it is
  still there, upload that file again and make the manifest again (`docs/TRYON_PACKS.md`).
- **"Try-On needs the detailed 3D body, which was not available just now."** The body for your scan could not be loaded (it is requested from the same mesh
  service as Body Scan, so it can take up to a minute on a cold start). Tap Try Again.
- **The garment floats away from the body or is far too big.** Send a screenshot, the size, and the height and weight on the scan. The body from the mesh
  service has a known height offset that these files have not been tested against, so this is the most likely first finding.
- **A fit takes much longer than 15 seconds.** Send the number. The slow part on a computer is the pass that keeps the garment off the skin (0.1 to 0.8
  seconds); the phone is not measured yet.
- **Going back.** `git revert` the commit and `eas update` again: the screen goes back to "Coming soon". The files in Storage can stay; nothing else uses them.

**Things this does not do**

- **It does not send your body anywhere new.** The only network use is downloading the garment files, and the same mesh request Body Scan already makes
  (only when your 3D body is not on the phone yet).
- **It does not put colour or fabric on the garment**, and it does not simulate cloth on the phone: the garment is blended from what was simulated on
  other bodies, so a body unlike any of them is flagged ("Your body shape is unusual for this garment, so the drape may be less exact.").
- **It does not change Body Scan, Shop or anything else.** Only the Try-On screen is different.

## Build tooling cleanup: the app opens as before (once, on the first update with it)

JavaScript only: no rules, no functions and no new build. The build no longer goes through a third-party toolkit in the Metro config, so its package
and the 41 packages only it pulled in (an AI SDK, an analytics client, web map libraries and `expo-device`) are gone from `package.json` and `bun.lock`.
Nothing in the app imported any of them. After CI is green, `eas update --branch main --environment production`, then close the app completely and
open it twice.

- [ ] The app opens to Home (or the sign-in screen when signed out) with no white screen and no error screen, both times.
- [ ] Open each of the five tabs, and one screen inside each. They load as before.
- [ ] Settings, Connect Spotify (if you use it): the connect screen opens as before. The Spotify token proxy's base URL variable is
      `EXPO_PUBLIC_SPOTIFY_PROXY_URL`. It has a name of its own because `EXPO_PUBLIC_API_BASE_URL` is the Cloud Functions address the recipe import
      uses, and one value must not serve both. Nothing in the repo or the workflows sets it, so the proxy list on a phone is empty, as it was before.

In the Codespace, `npm start` now runs `expo start --tunnel` directly (and `start-web` and `start-web-dev` run it with `--web`).

## Level-up celebration: a pop-up when a run, workout or meal takes you into a new level (once, on the first update with it)

JavaScript only: no rules, no functions and no new build. When XP you have just earned takes you into a new level, a full-screen pop-up comes up above
whatever screen you are on (`components/LevelUpCelebration.jsx`, shown by `components/LevelUpHost.jsx`). After CI is green,
`eas update --branch main --environment production`, then close the app completely and open it twice.

- [ ] Earn enough XP to cross a level (the Battle Pass screen shows how far you are from the next one; on an account that is close, finish a workout or
      a run). About a second after it is saved, the pop-up comes up over the finish screen.
- [ ] The ring fills, the number turns over to the new level with a buzz and a burst of confetti, then the XP multiplier and the XP to the next level slide
      in and "Keep going" turns black.
- [ ] "Keep going" closes it. Nothing underneath can be tapped while it is up, and the dark area around the card does not close it. (Android: the back
      button closes it too, but only once "Keep going" is on.)
- [ ] The level on Home, the Battle Pass and your profile is the one the pop-up says, and "To Level N" is the XP those screens show as left.
- [ ] Close the app and open it again: the pop-up does not come back. Sign in on another phone with the same account: no pop-up for levels you already have.
- [ ] Turn on Reduce Motion (iPhone: Settings > Accessibility > Motion; Android: Settings > Accessibility > Remove animations) and cross another level: the
      pop-up appears finished, with no movement and no confetti.
- [ ] With VoiceOver or TalkBack on, crossing a level says "Level up. You reached Level N."

**Things this does not do**

- **It does not change any XP, level, multiplier or reward.** It only shows what the XP rules already gave.
- **It is not shown for a level that is only loaded** (a new phone, the server's record arriving after an update), only for XP earned a moment ago.
- **It does not play before onboarding is finished**, and a pop-up that was never seen is not brought back after the app is closed.
- **Going back.** `git revert` the commit and `eas update` again; nothing else needs undoing.

## Achievement screen: tap an achievement on the Battle Pass to see its badge turn in 3D (once, on the first update with it)

JavaScript only: no rules, no functions and no new build. Each achievement on the Battle Pass now opens its own screen
(`app/achievement/[id].jsx`) with a gold-rimmed shield that lights up and spins (`components/AchievementBadge.jsx`). After CI is green,
`eas update --branch main --environment production`, then close the app completely and open it twice.

- [ ] Battle Pass > Achievements: tap one you have earned. The new screen opens with a black card. The badge starts dim, lights up after about half a
      second with a buzz, spins three times as it slows, and stops facing you. Gold sparkles twinkle around it, and once it has stopped it floats gently.
- [ ] The spin is smooth, with no stutter or flicker at the edge-on moment (try it on your oldest phone if you have one). Watch the gold rim: it should
      stay solid, with no gaps or lines, all the way round.
- [ ] Drag a finger across the card: the badge turns with it, shows the back with the gold Z of the Zown logo (the Z alone, no word), and when you let go it
      eases round to face you (a quick flick carries it further). Dragging up or down on the card scrolls the page and does not turn the badge.
- [ ] The icon and the Z look raised, standing out of the badge. On the front the icon stands on the shield by itself (no ring or coin around it) and
      throws a soft shadow down and to the right. On the back the Z has a lit top left edge, a gold side showing on its bottom right, and a shadow on the face.
      As you drag slowly, the icon and the Z move a little more than the face under them, so they seem to rise from it. Nothing flickers or jumps at
      the edge-on moment (try it on your oldest phone if you have one).
- [ ] Tap the badge once: it spins once more and stops facing you, with no second buzz.
- [ ] Under the card: the achievement's name, what it is for, "Earned" with the date the server unlocked it, the XP it gave ("+300 XP, XP earned") and its category.
- [ ] Tap one you have not earned: the badge stays dim with a lock on it, with no buzz and no spin (a drag still turns it). It says "Not earned yet" and shows
      the XP it will give. The ones that can be counted (workouts, streak, level, XP, calories in one workout) also show a progress bar, and its count
      is the same as the count on the Battle Pass card you tapped.
- [ ] The back arrow returns to the Battle Pass, on the same achievement list.
- [ ] Turn on Reduce Motion (iPhone: Settings > Accessibility > Motion; Android: Settings > Accessibility > Remove animations) and open an earned achievement:
      the badge is lit and facing you at once, with one buzz, and there are no sparkles, no float and no spin. A drag still turns it, with no animation.
- [ ] With VoiceOver or TalkBack on, the badge reads as "<name> badge, earned" (or "locked"), and says it can be turned.

**Things this does not do**

- **It does not change any XP, level or achievement.** It only shows what the server has unlocked. The date is the day the server recorded.
- **There is no "times earned" or "rarity"**: the app holds neither, so the two cells show the XP and the category instead.
- **It opens from the Battle Pass only.** The list under Profile > Achievements is not tappable yet.
- **It is not a 3D engine.** The badge and the Z are each drawn as a stack of thin layers, and the icon as one layer over its shadow, which is why it needs
  no new package and no new build. The shading on them is fixed (light from the top left); it does not follow the phone's tilt.
- **The Z is the Z of the logo image, traced** into one outline (`lib/zownMark.js`), so it is sharp at any size. If the logo changes, that file is the one to redo.
- **Going back.** `git revert` the commit and `eas update` again; nothing else needs undoing.

## 300 achievements and a 100-tier Battle Pass, all with ring badges (once, after the functions are deployed, then the update)

The app now has 300 achievements (ten ladders of milestones) and a Battle Pass of 100 tiers, one for each level. Every one has a badge: a
ring frame, a sports icon, and only gold and black, silver and black, or bronze and black. The server decides the unlocks and the claims, so
the functions go first, then the update:

1. `firebase deploy --only functions:onWorkoutComplete,functions:onXpClaim,functions:syncMyProgress,functions:claimBattlePassTier`
2. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it twice.

No rules change and no new build is needed. The functions have to go first: an updated phone would show tiers 21 to 100 as claimable, and the
old function would turn the claim away ("tier must be a whole number from 1 to 20").

The ladders are: workouts finished (64), days of streak (36, up to 400), most calories in one workout (24), level (40), total XP (44, up to
600,000, about the level 100 total), hikes (30), hike miles (30), strenuous hikes (16), virtual races (8) and journeys (8). Each ladder's first
40% of rungs is bronze, the next 35% silver and the last 25% gold.

- [ ] Battle Pass, the row of tiers: it opens at the next tier you can claim (or the first tier, if you have claimed none), and scrolls
      sideways through 100 tiers. Each has a ring badge with a sports icon: bronze for tiers 1 to 33, silver for 34 to 66, gold for 67 to 100,
      and every tenth tier a star. Tiers above your level are faded, with the XP they need. "Level N / 100" is above the row.
- [ ] Tiers 1 to 20 keep the rewards they had (Profile Badge, 100 Bonus XP, and so on, to OWN THE DAY Title). Tier 100 is "Level 100 Legend".
- [ ] Claim the tier at your level: the button dims for a moment, then the tier shows CLAIMED. Scrolling fast through the row does not stutter.
- [ ] Battle Pass > Achievements: the heading reads "N/300". Six are shown to begin with, the ones you have earned first (newest first), then the ones
      closest to earned. Each shows its ring badge (faded, with a small lock, when not earned) and "+N XP" or how far along you are (for example "4/10").
- [ ] "Show More Achievements (N left)" adds 24 at a time, and "Show Less" goes back to six. The category chips (Workout, Streak, Level, Xp, Hiking,
      Racing) still narrow the list.
- [ ] Virtual races and journeys show what they ask for instead of a count: the phone does not hold those, only the server does. They unlock all the same.
- [ ] Profile > Achievements > View All: "N OF 300 UNLOCKED", the unlocked ones first, 30 at a time, "Show more (N left)" at the bottom, each with its
      ring badge in the row.
- [ ] Tap an achievement on the Battle Pass: the 3D badge is now the ring frame in its metal, with the sports icon on the front and the Z on the back,
      still lit, turning and dim when not earned. The ring is solid with no gaps or lines as it turns edge-on (try it on your oldest phone if you have one).
- [ ] If you had earned achievements before: the eleven that kept their ids are still earned, with their old date, under their new names (First Steps is now
      Squat Goals, Week Warrior is Om-azing Week, Monthly Master is Balancing Act, 30 Days, Calorie Crusher is Squat Hard, Burn Harder, Dedicated Athlete is
      Perfect Ten, Fitness Enthusiast is Fifty and Fabulous, Fitness Legend is Triple Digits Unlocked, Rising Star is High Five, Level Five, Elite Athlete is
      Leap Into Double Digits, XP Collector is Pass the XP, Please, XP Master is Swing for the Fences). Anything below your level, XP, streak or workout
      count that the new ladders ask for (level 2, 100 XP and so on) is earned within a moment of the next workout or XP claim.
- [ ] Names: every achievement and every Battle Pass badge from tier 21 up has a playful name, and every name is about something in the app (workouts,
      streaks, calories, XP and levels, hikes, trail miles, virtual races, journeys, the exercises). None names swimming, boxing, fencing, skiing or any
      other sport the app does not have: where a badge shows one, the name winks at it with an idiom instead (your fifth virtual race, on a swimmer, is
      "Going Swimmingly"; 400 trail miles, on a ski slope, is "Uphill Both Ways"; your third hike is "Third Trail's a Charm"; tier 100 is "The Final Boss").
      They fit on their cards in two lines or fewer, on the Battle Pass grid, the tier row and the Achievements list. What each one asks for is still written
      plainly under the name.
- [ ] Settings > Open Source Licenses: the last section, "Artwork", credits "Sports icons, Vecteezy Free License, By M. M Afzal Baky (saz digital) on
      Vecteezy.com", and "View on Vecteezy.com" opens vecteezy.com.

**Things this does not do**

- **It does not change any XP, level or reward.** An achievement's "+N XP" is shown, as before, and is not paid out: the XP rules decide what XP is given.
- **Four achievements are gone**: weight lost, nutrition days, social and morning workouts. Nothing in the app ever counted them, so nobody could earn them.
- **The streak ladder stops at 400 days**, since the XP ledger keeps 400 active days.
- **There are 284 sports icons for 300 achievements**, so the 16 hardest achievements share an icon with an easier one; the frame or the metal differs.
- **The old list is not kept on the phone.** The phone now saves only what you have unlocked, as ids and times, and rebuilds the list from the app.
- **The Vecteezy licence** lets the icons be used in an app with the credit given. It does not let the icon files themselves be passed on, so the original
  files and the tracing script are not in this repository, and `lib/sportIcons.js` holds the traced icons only. If this repository is ever made public,
  decide whether to leave `lib/sportIcons.js` out of it.
- **Going back.** `git revert` the commits and `eas update` again. Put the old functions back too (`firebase deploy --only functions:...` from the commit
  before), or the old app would be told tiers 21 to 100 do not exist (it only shows 20, so nothing breaks), and achievements the old list does not know
  stay recorded on the server and are ignored.

## Premium Battle Pass rewards (once: the rules first, then the functions, then the update)

The Premium track of the Battle Pass is now a second row of 20 real-world rewards, one on every fifth level, for people with the Premium Pass. The free
100 tiers are untouched. The server decides every claim, so the order matters:

1. `firebase deploy --only firestore:rules --project zown-3c512` (keeps the pass and the claims out of the phone's reach before anything reads them)
2. `firebase deploy --only functions:claimPremiumReward,functions:generateBodyCompositionInsight,functions:postLLM,functions:deleteMyAccount --project zown-3c512`
3. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and open it twice.

No new build is needed (no new native module). An updated phone before step 2 would show Claim buttons the server cannot answer yet ("Could Not Claim").

The 20 rewards (the list is `lib/premiumRewards.js`; `functions/src/premiumRewards.js` is an exact copy and a test keeps them the same):

| Level | Reward | Level | Reward |
|---|---|---|---|
| 5 | 25 bonus AI messages | 55 | 75 bonus AI messages |
| 10 | 10% off gear (code) | 60 | Exclusive colorway 2 (code) |
| 15 | 1 free body scan | 65 | 25% off gear (code) |
| 20 | Free shipping (code) | 70 | 100 bonus AI messages |
| 25 | **7 days of Legend** | 75 | **A free shirt from the sale rack (code)** |
| 30 | 50 bonus AI messages | 80 | 1 free body scan |
| 35 | 15% off gear (code) | 85 | Exclusive colorway 3 (code) |
| 40 | Exclusive colorway 1 (code) | 90 | 30% off gear (code) |
| 45 | 1 free body scan | 95 | 150 bonus AI messages |
| 50 | **20% off gear (code)** | 100 | **30 days of Legend** |

**Giving someone the Premium Pass.** There is no purchase yet. In the Firebase console, Firestore, create `users/{uid}/data/premiumPass` with
`active` (boolean) `true`, `expiresAt` (leave it out, or a timestamp for when it ends) and `source` (string) `manual`. The phone picks it up within a moment.
Setting `active` to `false`, or an `expiresAt` in the past, takes the pass away: what was already claimed stays claimed and usable, and nothing new can be claimed.
When purchases are connected, the RevenueCat function writes this same document.

**What each reward does.**

- *Bonus AI messages* are spent only after the plan's own messages for the month run out (from the first message on Free), one at a time, and never expire. They never pay for the daily comments the app asks for by itself. A message that fails is given back.
- *Free body scan* opens the scan camera and its AI insight on a plan that does not include them (Free). It is used up when the insight is made, not when
  the camera opens, so a scan that fails costs nothing. Comparing scans needs a plan that includes the body scan (Pro or Legend).
- *Days of Legend* are a Legend plan that ends on a date (`entitlements/{uid}`, `source: 'battlepass'`). They are given only to a person on Free, or added to the
  end of a Battle Pass trial they already have. A person on a plan they bought, were given by hand, or earned from a friend (referral Pro days) keeps it, is told
  "You Already Have a Plan", and the tier stays there to claim: nothing is lost and nothing is replaced.
- *Codes* are made when the tier is claimed (`Z10-K7P2QX4M`, `ZSHIP-…`, `ZCOLOR-…`, `ZSHIRT-…`; no I, L, O, 0 or 1), are shown under My Rewards (Battle Pass, Premium
  track, "My Rewards"), and are also written to `rewardCodes/{CODE}` as `{ uid, tier, kind, percent?, number?, createdAt, redeemed: false }`. No rule names that
  collection, so only the functions and the console can touch it. Deleting an account removes that person's codes.

Check it with a Free account and a console open:

- [ ] Battle Pass, Premium Track, no pass: a "Premium Pass" card with "$9.99 / season", six lines that match the list above (20 rewards, up to 30% off and free
      shipping, a free shirt, 3 colorways, 7 and 30 days of Legend, 3 free scans and 400 bonus messages), and "Get the Premium Pass", which says purchases are not set up yet.
      All 20 rewards are listed, each with a lock and "Pass". The old "Unlock all 100 tiers" list is gone.
- [ ] Give yourself the pass in the console. Within a moment the card says "Premium Pass active", the rewards at or below your level have a CLAIM button, the
      ones above show their level, and a "My Rewards" button appears.
- [ ] Claim level 5: an alert says 25 bonus messages are added, the row says CLAIMED and "+25 bonus AI messages". My Rewards shows "25 bonus AI messages left". Claiming it
      again, or from a second phone at the same moment, adds nothing more.
- [ ] Use up the day's Coach messages (Free has 3), then send one more: it goes through, and My Rewards says 24 left. Turn on airplane mode and send one: it fails and the count is unchanged.
- [ ] Claim level 10: the alert points to My Rewards, which lists "Discount code, 10% off a gear order" with a code like `Z10-K7P2QX4M`. "Copy" turns to "Copied" and the code pastes.
      `rewardCodes/<that code>` exists in the console with your uid and `redeemed: false`.
- [ ] Claim level 15 (free body scan) on a Free account: Health, Body Composition shows a "1 free scan" pill and "Scan now" opens the camera instead of the plans. Take a scan:
      the insight arrives, the card goes back to "Legend" and "See plans", and My Rewards no longer lists a free scan. The scan stays viewable. Try opening the camera
      again: it shows the lock.
- [ ] Claim level 25 on a Free account: "Legend is on for 7 days", Settings, "Your plan" says Legend, and `entitlements/<your uid>` in the console has `source: battlepass` and an `expiresAt` seven days ahead. Then make a second account that has a Pro plan in the console
      (`source: manual`) and claim level 25 there: "You Already Have a Plan", the tier still shows CLAIM, and the plan is unchanged.
- [ ] A level below a tier: its CLAIM button is not there, only its level. (A claim sent to the server for it is refused too.)
- [ ] Set the pass's `expiresAt` to yesterday: the card goes back to offering the pass, everything already claimed still shows CLAIMED, and My Rewards still lists its codes.
- [ ] From the app, there is no way to write `users/{uid}/data/premiumPass` or `premiumRewards` (the emulator rules tests cover it: `npm run test:rules`, in CI).
- [ ] Delete a test account that has claimed a code: its `rewardCodes` documents are gone.

**Things this does not do**

- **It does not sell the Premium Pass.** "Get the Premium Pass" still says purchases are not set up, and "$9.99 / season" is the text the old card had. The pass is set by hand until RevenueCat is connected.
- **The shop does not know the codes yet.** A code is made, shown and recorded at `rewardCodes/{CODE}`, but Shopify has no matching discount, so typing one at checkout fails today.
  Making them work means a function that creates each code in Shopify (an Admin API token, a usage limit of one, and the right amount off, free shipping, colorway or shirt) and marks
  `redeemed` when it is used. The colorways, and the "free shirt from the sale rack", also need to exist in the shop. Until then, treat the codes as promises to honour by hand.
- **The free scan covers the scan's AI insight**, which is the part that runs on the server. The on-device measuring has always been free of the plan check. Comparing scans is still Legend.
- **Levels are claimed one tier at a time**, and the reward list is fixed in the app: changing it means changing both copies of `premiumRewards.js` and redeploying.
- **Going back.** `git revert` the commit, redeploy the four functions from the commit before, and `eas update` again. The documents written meanwhile
  (`premiumPass`, `premiumRewards`, `rewardCodes`) stay in Firestore and are ignored; any Legend days already given stay until they end.

## Milestone level celebrations: every fifth level (once, on the first update with it)

JavaScript only: no function, no rules, no new build. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and
open it twice.

The level-up pop-up already came up for every level that XP earned on the phone took you into. Every fifth level (5, 10, 15 ... 100) is now a milestone, and its
pop-up is bigger: a gold "MILESTONE" pill and a gold edge on the card, 90 pieces of confetti (mostly gold) instead of 40, a second buzz a moment after the first, and a
line that says which milestone it is. For someone with the Premium Pass it also names the Premium reward that level opens ("Premium reward ready: 7 Days of Legend"),
which is claimed on the Battle Pass, Premium track. Everything else about the pop-up is as before: it waits a moment after the XP lands, "Keep going" is the only way out,
and Reduce Motion gets it finished with no confetti.

To see one without playing to it: use a test account that is a few XP short of a milestone (level 5 starts at 4,184 XP, level 10 at 10,159, level 25 at 34,426), for
example by setting `total` in `users/{uid}/stats/xp` in the console to 100 XP less, then finish a workout or log a meal.

- [ ] Reach a level that is not a multiple of 5 (6, 7, 8, 9, 11 ...): the pop-up is the ordinary one, "LEVEL UP" in a black pill, no gold, one buzz.
- [ ] Reach level 5, 10, 15 and so on: "MILESTONE" in a gold pill, a gold edge on the card, "Level 10 is a milestone" under the headline, a bigger burst of confetti that is mostly gold,
      and two buzzes about a quarter of a second apart. "Keep going" comes on at the end and closes it.
- [ ] With the Premium Pass (see "Premium Battle Pass rewards"): a gold box under the numbers names the reward, for example "Premium reward ready: 10% Off Gear". Without the pass,
      or with a pass that has ended, the box is not there. On a level that is not a milestone it is never there.
- [ ] Open Battle Pass, Premium track after the milestone: that tier has a CLAIM button (if the level the phone showed is also the level the server has; if it says "Not Yet",
      wait a moment and try again).
- [ ] A big jump that passes more than one milestone (a long run after a long break, say) is one pop-up: "You jumped N levels, to Level 16", with "You passed milestones 5, 10 and 15"
      and, with the pass, all those rewards named (more than three are counted: "6 Premium rewards ready").
- [ ] Level 100: "MILESTONE", with the top level's own headline ("You reached Level 100, the top level") and "Max" for the next level.
- [ ] Settings, Accessibility, Reduce Motion on: a milestone shows finished and gold, with no confetti and one buzz.
- [ ] Signing in on a new phone at level 25 shows no pop-up: milestones, like levels, are celebrated only for XP earned on the phone.

**Things this does not do**

- **It adds no reward of its own.** The rewards are the Battle Pass tiers (every level) and the Premium rewards (every fifth level); the pop-up only tells you about them.
- **The reward line is only a notice.** It does not claim anything, and there is no button in the pop-up to the Battle Pass.
- **Going back.** `git revert` the commit and `eas update` again.

## Progress tab: week, weight chart, one scan card, goals you can change, and a month chart (once, on the first update with it)

JavaScript only: no function, no rules change, no new build. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and
open it twice. Open Profile, then Progress.

What changed, top to bottom:

- **This Week** is new: workouts, runs, calories and the day streak since Monday, and a Monday to Sunday row with the days you trained filled in black (today has a ring).
- **Weight** now says how old the latest weigh-in is ("Logged Aug 12 · 3 months ago"), has Log Weight in the card's top corner, and after 14 days shows a small orange note to log
  a new one. With one weigh-in it is a short card (no empty chart) that says what unlocks the chart. With two or more it draws the line with the 7-day trend, the target as a
  dashed green line, and 1W / 1M / 3M / All buttons, with "N lbs to go" on a progress bar.
- **Body Scans** is one card: the latest scan's body fat, lean mass and BMI, what changed since the scan before it, New Scan, "View full scan", and the Current / Pick one / Compare
  viewer. The separate Latest Scan card and the scan list are gone.
- **Goals** can be edited, deleted and (for goals you keep by hand) marked complete. A goal can also be counted by the app: workouts, run distance or calories, this week or this
  month. Those move on their own and show as "Done this week" when reached; they start again each week or month.
- **Month** has the Level (with the XP left to the next level) where the XP box was, and a bar chart of the last six months (Sessions or Calories).

Weight stays in lbs and measurements in cm. The Measurements card is as it was.

- [ ] Progress opens with This Week first. On a day you have done a workout or a run, that day is a black circle and the four numbers match what the Workouts tab shows for the week.
- [ ] Weight with a weigh-in older than two weeks: the date and "N months ago" show under the weight, and the orange note's tap opens Log Weight. Log a weight: the note goes, it says "Logged today".
- [ ] Weight with only one weigh-in: no chart, a line says to log one more. After the second one the chart appears; switch 1W / 1M / 3M / All and the line changes. A range with fewer than
      two weigh-ins says so instead of drawing.
- [ ] Set a target weight from the "Target" line: the dashed green line and "N lbs to go" appear, and the bar fills as you get closer.
- [ ] Body Scans: one card. With two or more scans the three numbers show an arrow and what changed (green when it is better, orange when it is not, "No change" in grey). With one scan it says
      it is your first. "View full scan" opens the latest scan; Pick one and Compare work as before.
- [ ] Goals, Add Goal: make "3 workouts a week" counted by Workouts, This week. It starts at what you have already done this week, and goes up when you finish a workout (reopen Progress to see it).
- [ ] Goals, a goal kept by hand: edit it (pencil), change the target or how far along you are, save. Tap the circle to mark it complete: it moves under Completed in green.
- [ ] Goals, trash: asks first. Cancel keeps it; Delete removes it.
- [ ] Goals, a run distance goal: its unit is the one in Settings when you made it (miles or km). Changing the Settings unit later does not change that goal.
- [ ] The Calendar and the Coach show the same numbers for a counted goal after you have opened Progress once (the screen saves the number it counts).
- [ ] Month: the Level tile shows your level and "N XP to Level N+1" ("Top level" at 100). The bar chart shows six months with this month in black; Calories switches it, and "Best month" is named.
- [ ] Everything is the same white cards, black buttons and grey type as Health and Workouts, with no new colours except the green and orange that already mean better and worse.

**Things this does not do**

- **It does not change the weight unit.** Weight shows in lbs and measurements in cm, as before.
- **The goal form has no deadline.** A new goal has none, and an old goal keeps whatever deadline it had. A counted goal simply repeats every week or month.
- **Goals made before this update keep working.** They are goals kept by hand, as they were; there is no setting to change in the database or the rules.
- **Going back.** `git revert` the commit and `eas update` again. Goals made with counting keep two extra fields (`metric`, `period`) that the old screen ignores.

## Health tab: Today first, readings against your usual, Readiness behind a tap, and pull down to refresh (once, on the first update with it)

JavaScript only: no function, no rules change, no new build. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and
open it twice. Open Health. This needs a real iPhone with Apple Health (or a connected wearable) to see the readings; the simulator has none.

What changed, top to bottom:

- **Today** (it was "Health Metrics" and sat near the bottom) is now first: steps with a comma ("7,240"), sleep and water, each with its goal under the name.
- **Recovery** tiles say how the reading compares with your usual ("↓ 3 vs your usual 60", green when it is better, orange when it is not, "About your usual" in grey). The line under
  the tiles says how old the readings are ("From Apple Health · resting HR today, HRV 3 days ago"). Your usual is the average of the 4 weeks before the reading, the same one Readiness
  uses, and needs at least 10 days of readings; with fewer there is no comparison, only the number.
- **Readiness** shows the score and its band first. "How it's worked out" opens the four rows and the formula. Before there is a score the rows show at once, because they explain why.
- **Training Load** has a labelled scale under the bar (Below usual / Typical / Higher). Before it has enough history it says "N of 5 days with a workout, run or hike so far" with a bar.
- **Muscle Fatigue** is a short note until a muscle has some fatigue to show, then the body map as before.
- **Body Composition** is a white card like the rest. With two or more scans it adds "Body fat down 1.2% since Aug 12" (green down, orange up). **View progress** now opens the Progress
  tab; it used to do nothing.
- **Trends** has a Steps chart first, and the charts have the same soft shadow as the other cards instead of an outline.
- **Pull down** reads Apple Health again (steps, resting heart rate, HRV, sleep) and the saved record, instead of only reloading what was saved.

Weight stays in lbs and measurements in cm. Wearable Sync and the cross-training insight are as they were.

- [ ] Health opens with Today first (Steps, Sleep, Hydration, each with "Goal ..."), then Recovery, Readiness, Training Load, Muscle Fatigue, Body Composition, Trends, Wearable Sync.
- [ ] Steps match the Apple Health app and show a comma at 1,000 or more.
- [ ] Recovery, with a few weeks of readings: each tile shows an arrow and "vs your usual N". Resting heart rate lower than usual is green; HRV higher than usual is green. The line under the
      tiles says today, yesterday or "N days ago" for each reading.
- [ ] Recovery, with under two weeks of readings: only the numbers, no comparison.
- [ ] Readiness with a score: just the number and band. Tap "How it's worked out": four rows and the formula open; tap again and they close.
- [ ] Training Load with under 5 days of workouts, runs or hikes in the last 4 weeks: the days count and bar are there. Log a workout and reopen Health: the count goes up by one (a second
      workout on the same day does not count twice).
- [ ] Training Load with enough history: Below usual, Typical and Higher sit under the bar, and the dot is in the matching part.
- [ ] Muscle Fatigue with no recent workout, run or hike: a short note, no tall empty box.
- [ ] Body Composition with two or more scans: the body fat change line and its date. Tap View progress: the Progress tab opens (not the scan). Tap the card: the latest scan opens. New scan
      opens the camera, as before.
- [ ] Trends: Steps is the first chart. Switching 7 days / 28 days changes all five.
- [ ] Take a walk, then pull Health down: the spinner shows, and the steps and the recovery readings update without leaving the screen.
- [ ] Everything is the same white cards, black buttons and grey type as Progress, with no new colours except the green and orange that already mean better and worse.

**Things this does not do**

- **It does not change units.** Weight is in lbs and measurements in cm, as before.
- **It does not add history it never had.** Apple Health gives its latest samples, so a reading can be a few days old (the line says so). The Steps chart is built one day at a time
  from the days the app has recorded; it does not go back in time.
- **It does not change how Readiness, Training Load or Muscle Fatigue are worked out.** Only what is shown around the numbers changed.
- **Going back.** `git revert` the commit and `eas update` again. Nothing is saved in a new place, so there is nothing to undo in the database.

## Achievements: badges on Profile, tap any badge to see how to unlock it, and "Show more" clear of the bottom bar (once, on the first update with it)

JavaScript only: no function, no rules change, no new build. `eas update --branch main --environment production` (from inside `expo/`), then close the app completely and
open it twice.

What changed:

- **Profile, Achievements strip.** Each circle was a black dot with nothing in it (it asked every achievement for an icon the 300-achievement catalogue no longer gives). It now draws the
  achievement's own badge, in full when earned and faded when not. The strip shows the earned ones first, then the next ones to earn, 20 in all; **View All** has the rest.
- **Tapping a badge opens that achievement's screen**, on Profile and on the Achievements page, for a locked one too. The screen says what it asks for ("Finish 130 workouts"), that it is
  not earned yet and the XP it gives.
- **Achievements page, BADGES grid.** These 15 older badges are a separate set from the 300 achievements, so they have no achievement screen. Tapping one opens a small card with its name,
  whether it is unlocked (and the date) and "How to unlock" (or "How you earned it"). Close, or tap outside the card, to dismiss it.
- **Achievements page, bottom.** There is now room under the list, so the last row and **Show more** scroll up clear of the floating bottom bar instead of stopping behind it.

- [ ] Profile > Achievements: every circle shows a badge (a coloured ring with a sports icon). Earned ones are bright and come first; the rest are faded.
- [ ] Tap an earned badge on Profile: its screen opens, with the badge turning. Go back, tap a faded one: its screen opens with the badge dim and a lock, "Not earned yet", and what it asks for.
- [ ] Tap **View All**: the Achievements page opens, as before.
- [ ] Achievements page, list: tap any row (an unlocked one and a locked one): its screen opens. Go back: you are on the same place in the list.
- [ ] Achievements page, BADGES grid: tap a badge. A card opens. For one you have not unlocked it says Locked and "How to unlock". For one you have, it says "Unlocked" with the date.
      Tap Close, then open another and tap the dark area outside the card: both close it. Tapping the card itself does not.
- [ ] Achievements page: scroll to the bottom. **Show more (N left)** sits clearly above the bottom bar and can be tapped. Tap it, scroll to the bottom again: the last row and the button
      are clear of the bar again.
- [ ] Small phone (an SE) and large phone (a Max): Show more is clear of the bar on both.

**Things this does not do**

- **It does not show how far along you are on these two pages.** The "12 of 30" bar on an achievement's screen is only filled in when you open it from the Battle Pass, which is where that
  count is worked out. From Profile and the Achievements page the screen shows what the achievement asks for, without the bar.
- **It does not change which badges you have unlocked.** The server still decides that; nothing here writes an unlock.
- **Going back.** `git revert` the commit and `eas update` again. Nothing is saved in a new place, so there is nothing to undo in the database.

## Home tiles: "View more" opens a detail page for Heart, Sleep, Resting HRV and Hydration (once, on the first update with it)

JavaScript only: no function, no rules change, no new build, no new native module. `eas update --branch main --environment production --message "..."` (from inside `expo/`), then close
the app completely and open it twice.

What changed:

- **Home, four expanded tiles.** Heart, Sleep, Resting HRV and Hydration each have a **View more** button beside the one they already had (Manage Devices or Connect Device, View Health, View
  Health, View Nutrition). The two sit side by side, each half the row.
- **The detail page** (`/health/heart`, `/health/sleep`, `/health/hrv`, `/health/hydration`) is about your own numbers. It shows today's reading and where it came from, how it compares with
  your own usual (the same usual the Health tab uses, once there are 10 readings from the last 4 weeks), the last 7 or 28 days as a chart, and a **For you** card.
- **For you** is worked out from your own readings, last night's sleep, today's water, your age and gender, and the workouts, runs and hikes you have logged. Examples: your lowest and highest
  day of the last 4 weeks; your HRV or resting heart rate on the days you slept 7 hours or more against the days you slept less; HRV on the days after you trained against the days after you did
  not; days in a row below your usual; last week's nights added up against 7 hours; your water goal against the guideline for your gender. A sentence only appears when there is enough to say it
  (at least 3 days on each side of a comparison, a usual from 10 readings), and with too little the card says nothing yet instead of guessing. These are patterns in your readings, not causes.
- **A general sentence sits under a finding only when your numbers point the way it says**: for example the sentence that short sleep raises resting heart rate appears only when your heart rate
  was higher on your shorter nights. The pages do not say where their general information came from. That list is in **Settings, About, Health information sources**, by page, each source opening
  in the browser.
- **Your age and gender are used.** Resting heart rate and HRV show the range for your age and the table row for it is highlighted (the table is not shown without your age); Hydration shows the
  guideline for your gender (both when it is not set). Nothing is shown for an age with no range (under 18 for heart rate, under 20 for HRV, under 19 for water), and the 7 hour sleep figure is
  not held against under 18s.
- **Apple Health's HRV is SDNN, and the age ranges are RMSSD**, so with an Apple Health reading the page says so and does not compare the two.
- **The bottom bar stays** on these pages, under the Health tab, with room under the last card.

- [ ] Home: open Heart. **View more** sits beside Manage Devices (or Connect Device), both the same height. Tap **View more**: the Resting heart rate page opens. Tap the back arrow: Home, with the tile as it was.
- [ ] Same for Sleep and Resting HRV (beside View Health) and Hydration (beside View Nutrition). The old button in each still goes where it did.
- [ ] Resting heart rate page: the number matches the tile. The caption says where it came from and how old it is ("From Apple Health · today"). With 10 or more readings in the last 4 weeks, "Against your
      usual" shows an arrow and your usual; green for a lower resting rate, orange for a higher one. Your age's row in the table is highlighted. With fewer readings, the usual says how many you have.
- [ ] **For you** on Heart: your lowest and highest resting heart rate of the last 4 weeks, with the days. Check one against the 28-day chart. On a day your resting heart rate is above your usual, with
      under 7 hours of sleep or water under your goal, it says so and names which.
- [ ] Sleep page: last night's hours, "Against 7 hours", "Against your usual" (green for longer, orange for shorter), and "Last 7 days" (nights at 7 h or more out of the nights with a reading).
      **For you** adds up how many hours the last week was short of 7 and names the shortest night. Check the total against the chart.
- [ ] Resting HRV page with Apple Health: the title says SDNN, a note says the ranges are RMSSD, and no range is set against your reading. With a wearable (RMSSD) your age's range is shown.
      **For you** says how far today's reading is from your usual in percent. After a few days of training logged, it sets your HRV on the days after training against the other days.
- [ ] Hydration page: matches the tile (glasses, and ml at 250 per glass). The guideline is the one for your gender, and **For you** sets your goal in ml against it. Log a workout today and it says so.
      A note says there is no history chart.
- [ ] A page with little data (a new install, or a device just connected) says "Nothing to point out yet" instead of showing sentences.
- [ ] Charts: 7 days and 28 days switch, tapping the chart reads out a day, and days with no reading are gaps in the line.
- [ ] **A reading from an earlier day is a dash.** Apple Health gives its latest sample, whatever day it is from, so if your last resting heart rate or HRV is from a day before today: the Heart and
      Resting HRV tiles on Home show a dash, and their panels say there is no reading from today yet (no number). On the detail page the number is a dash with no unit, the caption says
      "No reading today. The last one was 3 days ago, from Apple Health." (the day, not the number), "Against your usual" becomes "Your usual", the age range is still shown but without where your
      reading sits in it, and the chart still draws the past days. A reading taken today shows as before. Resting heart rate and HRV are judged separately, so one can be a dash and the other a number.
      A day counts as today in your own time zone, so a reading from late last evening is yesterday's, and a resting heart rate Apple Health has not yet filed for today shows as a dash until it has.
- [ ] None of the four pages has a Sources card, a "From ..." line over the age table, or a source named in front of a sentence.
- [ ] Settings > About: **Health information sources** sits after Open Source Licenses. Tap it: a screen lists the sources under Resting heart rate, Sleep, Resting HRV and Hydration (Sleep and
      Hydration have two each), each with its title and what the page took from it, and the bottom bar is hidden. Tap a source: the page opens in the browser. Back: Settings.
- [ ] Scroll to the bottom of each page: the last card and the "not medical advice" line are clear of the floating bar. Small phone (an SE) and large phone (a Max).

**Things this does not do**

- **Hydration has no history chart.** The app keeps today's total only (it resets each day), so there is nothing to draw. Keeping a daily record of water would be a separate change.
- **It does not give advice.** The general sentences repeat what the pages listed under Settings, About, Health information sources say. health.com's HRV page and Hydrate's data page could not be opened when this
  was written, so nothing is taken from them; Hydrate's calculator page is used for the water guideline.
- **Steps, Calories, Total Daily XP and Stories Climbed have no new page.** The first three already open their own detail inside the tile; Stories Climbed only has today's floors.
- **Going back.** `git revert` the commit and `eas update` again. Nothing is saved in a new place, so there is nothing to undo in the database.

## Hiking Near You and Recipes: opening faster (once: the functions first, then the update)

Two parts. The functions make the biggest change (the recipe answers are much smaller; the places search brings its photos with it). The update makes the screen start sooner and reopen at once.
The update works without the functions, only slower on the points below, so the order is not a safety matter:

1. `firebase deploy --only functions:browseSpoonacularRecipes,functions:browseSpoonacularRecipesBatch,functions:searchPlacesNearby,functions:getPlacesPhotoUri --project zown-3c512`
2. `eas update --branch main --environment production --message "Hiking and Recipes open faster"` (from inside `expo/`; put your own words in the message), then close the app completely and open it twice.

What changed:

- **Recipes (functions).** Spoonacular sends each recipe whole (the summary, every step, every nutrient of the recipe and of each ingredient). The tab shows a title, a photo and four figures. The function
  now sends back only what the tab reads, so the answer for the first screen is a small fraction of the size. The cards, the figures and the ranking are the same as before.
- **Hiking, the start (update).** The search starts from the last position the phone has (up to 5 minutes old, within 500 m) instead of waiting for a new GPS fix. With none, it asks for a new one as before.
- **Hiking, the search (update).** The trail service still goes first. If it fails, finds nothing, or has not answered in 1.5 seconds, Google Places is asked too (before, only after the trail service had
  given up), and the first list with trails is shown.
- **Hiking, the photos (functions + update).** The first 10 places come back from the search with their card photo, instead of each card asking a separate function for its own.
- **Hiking, coming back (update).** A list found under 3 minutes ago, near where you are, is shown as it is with no new search. A list up to 30 minutes old is shown at once while a new one is looked for
  (no spinner). A list from somewhere else (3 km or more away), or older than 30 minutes, is not shown. The list is kept in memory only, never saved to the phone.

Check on the phone:

- [ ] Open Running, then Hiking Near You, with Location on. The spinner is short, and trail cards appear with their photos (the first ten) rather than grey boxes that fill in later.
- [ ] Go back and open Hiking Near You again within 3 minutes: the list is there at once, no spinner. Wait about 5 minutes, open it again: the old list is there at once, and the new one replaces it
      quietly a moment later.
- [ ] Close the app completely and open Hiking Near You: it does not show the list from before you closed it (the list is not kept on the phone).
- [ ] Turn Wi-Fi and mobile data off, open Hiking Near You after closing the app: you get "Couldn't load nearby trails." with **Try Again** and **Open saved trails**. Turn data on, tap **Try Again**: the list loads.
- [ ] Turn Location off for the app: "Location access is needed" with **Enable Location**, as before.
- [ ] Open a trail from the list: its page shows its larger photo as before (it asks for its own; the card photo is not stretched).
- [ ] Recipes tab, first open after midday (or the first open of a meal time of the day): the first recipes arrive sooner than before. Open it again: the recipes are there at once, as before.
- [ ] Search a recipe, tap a chip, and try **Cook with what I have**: results, calories, protein and the "uses / needs" lines look the same as before.

**Things this does not do**

- **The first open can still wait for a function that is starting from nothing.** Firebase stops idle functions and starts them on the next call, which costs a second or more. Keeping one running (`minInstances: 1`
  on a function) removes that wait and is billed all month; it is not set here.
- **Recipes the phone kept from earlier are unchanged.** The tab still shows what it kept from last time (for up to 7 days) while it fetches new ones; this change does not touch that.
- **Going back.** `git revert` the commit, `firebase deploy` the same functions again, and `eas update`. Nothing is saved in a new place, so there is nothing to undo in the database.

## The workout in rounds, a set at a time, with the next set adjusting; a looping video; the notes in Help & FAQ; and the sodium on the Luna Lemon Zest bar (once, on the first update with it)

One update, from `expo/`: `eas update --branch main --environment production --message "..."` (put your own words in the message), then close the app completely and open it twice. No functions change.

What changed:

- **A workout is done in rounds.** Set 1 of every exercise in order (Overhead Press, Incline Dumbbell Press, Lateral Raise, ...), then set 2 of every exercise in the same order, and so on to the last set.
  An exercise with fewer sets than the others drops out of the later rounds. A timed-only exercise (a plank) comes up once, in round 1. The screen says "Round 1 of 3" above the set.
- **Only the set that is up is shown.** One row (weight and reps, or reps only for a push-up or pull-up) with Easy / OK / Hard. Rating it logs it and moves to the next exercise's set. "Next Moves" lists
  the sets still to come, a card per set, and tapping one jumps to it. "Workout Progress" counts sets.
- **The next set adjusts to how a set felt, and only ever down.** Easy and OK leave the next set of that exercise as planned: nothing goes up inside a workout (weight and reps go up between workouts, by the
  existing rules, when every set reached the top of the range). Hard brings it down. The weight comes down first, by whole plate steps (5 lb or 2.5 kg), to the weight that would have left the planned
  reps in the tank, never more than about 10% at once, with the same reps. If the next set is Hard again, the reps come down instead (a few at a time, to what the set says, never more than 2 under the bottom of
  the range), and only when the reps would fall below that does the weight come down again. When the set missed by less than half a plate the weight stays and the reps come down by a rep or two. Bodyweight
  exercises change the reps only. The boxes of the next set start with the new numbers and you can type over them. This is the reps-in-reserve way of adjusting load (Zourdos et al. 2016; the APRE study,
  Mann et al. 2010, cut the next load 5-10 lb after a set that fell short), with the increases left to the session-to-session progression (ACSM position stand, 2009).
- **The video box.** The timer stays over it: for a set of reps it counts down 3 seconds a rep (10 reps is 0:30); a timed exercise counts its own time. The movement plays in the box over and over with no sound
  (a video when the exercise has one, otherwise the animated GIF or picture). The full-screen button opens the same, whole.
- **Notes moved to Help & FAQ.** The lines under "Today's target" (the kind of day, the rep range, how many reps to leave, the share of your 1-rep max, the reason) and the line explaining Easy / OK / Hard
  are gone from the workout screen. Help & FAQ, under Workouts & Running, has: How do rounds work in a workout?, What does "Today's target" mean?, What do Easy, OK and Hard mean?, How does the workout adjust to
  how a set went? (down only: the weight first, then the reps), and What is the timer in the video box?
- **Sodium.** A food's sodium of more than any food can hold (more than 39,340 mg in 100 g, the sodium in pure table salt) is read as the figure in the wrong unit (a thousandth of it) when that fits, and left out
  when it does not. The Luna Lemon Zest bar showed 229,000 mg where its label has 109.9 mg in a 48 g bar (229 mg per 100 g), exactly 1000 times too much. Both ways the app reads a Calorie API food, the barcode
  scan and the search, use the check, and a listed sodium is also checked against a listed salt. Foods already in your diary, recents, favourites and meal plan are corrected when the app loads them.

Check on the phone:

- [ ] Start a workout with at least three exercises with 3 sets (Overhead Press, Incline Dumbbell Press, Lateral Raise). The top of the set area says "Round 1 of 3" and shows one row, "Set 1", not three.
- [ ] Type a weight and reps and tap OK. The next exercise comes up with its own "Set 1", empty or with its target, and the set you logged is not on screen. After the last exercise of the round it says "Round 2 of 3"
      and is back on the first exercise with "Set 2".
- [ ] Go through to the end: every exercise's set 3 comes in round 3, the last card says "Last set!" and the middle button says "Finish workout". The workout saves and the history and XP are as before.
- [ ] Round 1: log the first exercise as Hard with the weight clearly too heavy (say 50 lb for 6 reps when 10 were planned). In round 2 its weight box starts lower (45 lb) and the reps box still says 10. Log that
      set as Hard too (45 lb x 10): in round 3 the weight is still 45 and the reps box is lower (9 for an intermediate lifter, 8 for a beginner, who is asked to leave 3 reps in the tank; an advanced lifter, asked to leave 1, stays at 10). It never starts heavier or longer than the plan.
- [ ] Log a set as Hard when you only just missed (say 50 lb for 10 when 10 were planned, 1 left): the next set keeps 50 lb and asks for fewer reps (9 for an intermediate lifter, 8 for a beginner), not a lower weight.
- [ ] Log a set as Easy with more reps than planned: the next set of that exercise is exactly as planned, not heavier. Same after OK.
- [ ] No lines of small print under "Today's target" or above the set row. Help & FAQ has the five questions above (search for "round" or "target").
- [ ] The video box: the timer is still over it (0:30 for 10 reps, 0:36 for 12, 0:45 for 15) and counts down. The movement plays in the box over and over, with no sound (media volume up, silent switch off: nothing).
      If an exercise has no video the box shows the GIF or picture; if it has neither it shows the figure as before.
- [ ] The full-screen button on the video box opens the movement whole, looping with no sound, and closes.
- [ ] Leave a workout part way (the back arrow, Save Progress), then open it from Workouts: the button says "Continue Workout", and it opens on the next set of the round you were in (not set 1 again).
- [ ] Nutrition, log the Luna Lemon Zest bar (scan it, or search it): the sodium is about 110 mg for the bar (229 mg per 100 g, 48 g), not 229,000 mg. Look at a food you ate before: if one showed an absurd sodium
      before, it is corrected now.
- [ ] Log a few other foods (a can of soup, a bag of chips, a sports drink): the sodium matches the label, as before.

**Things this does not do**

- **It cannot see the Calorie API's own record**, only what comes back from it. The slip is a figure in the wrong unit; a figure that is wrong but possible (say 22,000 mg of sodium for something with 22 mg) is only
  caught when the label also lists salt. If you see another food with a sodium that is wrong but not absurd, tell me which one and I will look at its record.
- **The fat of that bar still shows 0 g**, as its record lists no fat. That is a different thing from the sodium and is not changed here.
- **If the video box stays empty** (the figure shows), the lookup found nothing for that exercise, or the exercise service did not answer. The timer works either way. That is not changed by this update.
- **Going back.** `git revert` the commit and `eas update` again. Nothing is saved in a new place except the count of sets done in a workout left part way, which the old app ignores.

## The workout screen's layout, and the recipe page's bottom bar (once, on the first update with it)

The active workout screen is laid out on an 8-pt grid with every control at least 44 pt (lib/workoutLayout.js), and the recipe page's meal choice and Log This Meal stand above the floating navigation
(lib/bottomNavigationLayout.js). `__tests__/activeWorkoutLayout.test.jsx` and `__tests__/recipeActionBar.test.jsx` check the numbers on the real screens; they cannot say how it looks.

Check on the phone (an iPhone with a notch and no home button, and a small phone or an Android phone if you have one):

- [ ] Active workout: the back arrow and the three dots are well below the clock and the notch, and both are easy to hit with a thumb, including a little to the side of the icon.
- [ ] The demo box is about a third of the screen. Under it, without scrolling, you can see "Round 1 of 3", the target, the Set row with the two boxes, and the Easy / OK / Hard buttons.
- [ ] A square demo clip (most GIFs) shows the whole movement, head to feet, not cropped, with the clip's own studio colour at the sides (no dark bars; see "Video box: the whole clip, centered"). The timer and the full-screen button are still over the box.
- [ ] The weight and reps boxes are big enough to tap and type in (48 high). Easy, OK and Hard are three equal buttons on a row of their own, with a small gap between them.
- [ ] The left edge lines up all the way down: the demo box, the exercise name, "Round 1 of 3", the target, the inputs, Workout Progress, Next Moves and the first card.
- [ ] The black control pill floats above the home-indicator line at the bottom (not touching it), and the three buttons on it are easy to hit.
- [ ] Scroll to the bottom: the Next Moves cards come up clear above the pill, none of them hidden behind it.
- [ ] On a small phone (iPhone SE), the set to log is still above the pill, or needs only a small scroll if the exercise has the Check my form link.
- [ ] Tap the full-screen button: the close button is below the notch, easy to hit. Tap the three dots: the menu opens just under them.
- [ ] Recipe page (open any saved recipe, scroll to the Instructions): the four meal pills (Breakfast, Lunch, Dinner, Snack) and Log This Meal are fully above the navigation bar, with a small gap, and the middle (Home)
      button does not cover any of them. Tap each pill and Log This Meal: they work.
- [ ] Scroll to the end of the recipe: the last instruction card is fully visible above the pills, not behind them.
- [ ] Turn the phone's text size up to the largest: the pills and the button may be taller, but the last instruction card can still be scrolled clear of them.

**Things this does not do**

- **The other screens are not changed.** Only the active workout page and the recipe page. The other screens with a bar at the bottom either hide the navigation or already stand above it.
- **The demo is a third of the screen, not a fixed size.** That is a choice (it keeps the set to log in view), not a rule from Apple or Google. If you want the demo bigger, the share is `DEMO.share` in lib/workoutLayout.js.
- **Going back.** `git revert` the commit and `eas update` again. Nothing is saved.

## The Coach puts a training program on your calendar, on the days you choose (once, on the first update with it)

You can tell the Coach "put my Push Pull program on Monday, Wednesday and Friday" and, after you say yes, every session of the program goes on the calendar. The Coach now also knows what programs the app has (name, level, the days of a week and the exercises on each,
the sets and reps by week, and which week you are in) and the names of your saved recipes with their calories and macros; it is not told your weights or reps, your heart rate, your notes, or anything inside a recipe other than its name, time, servings and nutrition.
The dates are worked out by the app (lib/programSchedule.js), not written by the Coach. This is an app-only change: there are no functions to deploy. `__tests__/coachScheduleProgram.test.js`, `programSchedule.test.js`, `coachProgramCalendar.test.js`,
`coachProgramScreen.test.jsx` and `coachCatalog*.test.js` check the rules; they cannot say how the Coach words things.

Check on the phone (Settings > AI Coach > "Let the coach add to my calendar" on):

- [ ] Open the Coach and say "put my push pull program on Monday, Wednesday and Friday". You get a Yes / No card that says "Put Push Pull Powerhouse on your calendar: 27 sessions, Mon/Wed/Fri at 7:00 AM" with the first and last dates.
- [ ] Tap Yes. The Coach says it put the program on your calendar (27 sessions). Open the calendar: Push on a Monday, Pull on a Wednesday, Legs on a Friday, for nine weeks, each at 7:00 AM.
- [ ] Tap a session. Its title says the day and the week ("Push Pull Powerhouse: Push, Week 1") and its notes list the exercises with sets x reps. (Tapping it does not open the workout; that is not part of this.)
- [ ] Say "move it to Tuesday, Thursday and Saturday". The card says "Replaces the 27 sessions of it already on your calendar". After Yes the calendar has 27 sessions, not 54, all on the new days.
- [ ] Say "put it on my calendar at 6 pm, starting next Monday". The card shows 6:00 PM and the right start date.
- [ ] Say "put it on my calendar" without any days. The Coach asks which days (it should not guess).
- [ ] Say "put it on Monday and Friday". There is no card; the chat says it trains 3 days a week and asks which 3 days.
- [ ] Finish a program session in the app (a whole day), then say "put the rest of my program on Monday, Wednesday and Friday". The card does not include the day you finished and says which week it carries on from.
- [ ] Ask "what recipes do I have saved?". It lists names. Ask "what's in my push pull program?". It lists the days and exercises. Neither answer should mention your weight, injuries or health readings unless you asked about them.
- [ ] Turn "Let the coach add to my calendar" off and ask again: no card, and the chat says that setting is off.

**Things this does not do**

- **Tapping a calendar session does not open the program day.** The sessions are plain calendar workouts with the exercises in the notes. Linking them to the program's session screen would be a separate change.
- **A program is put on exactly as many days as it trains.** Push Pull Powerhouse has three days a week (its tile says "6x/week", which does not match the three days in the program itself; that text is not changed here), so two or four days is refused with a question.
- **The calendar does not follow what you finish.** Finishing a program day in the app counts toward the program, not toward the calendar session; when you ask the Coach again it leaves the finished days out, and a calendar session you tick off yourself is left where it is.
- **The recipes are told to the Coach by name.** To put one on the calendar the Coach uses a meal in a nutrition plan, which is checked against your allergies and food rules.
- **Going back.** `git revert` the commit and `eas update` again. The sessions already on the calendar stay (they are ordinary events you can delete).

## Thumbs on the Coach's answers, and the app counts what happens to its proposals (once, on the first update with it)

Under every answer the Coach gives there is now a thumbs-up and a thumbs-down. A tap rates that answer (the thumb fills in), a second tap on the same thumb takes it back, and a tap on the other thumb changes it. The app also counts what becomes of the Coach's Yes / No cards
(accepted, partly saved, failed, declined, or changed because you typed something else) and how often it has to fix or turn down something the Coach sent (a program on the wrong number of days, a block it could not read, the calendar asked for while that switch is off).
These counts go to Firebase Analytics as three events (`coach_feedback`, `coach_proposal_outcome`, `coach_action_problem`). They carry names only: the rating, whether the answer was a chat answer or a proposal, the kinds of action in it (for example `schedule_program`), and a short code.
They never carry what you typed, what the Coach said, or anything about your body. This is an app-only change: there are no functions to deploy. `__tests__/coachFeedback.test.js`, `coachFeedbackScreen.test.jsx` and `analytics.test.js` check the rules; they cannot see the thumbs on a phone or the events in Firebase.

Check on the phone:

- [ ] Open the Coach and ask a plain question. Under the answer there are two small thumbs. Tap the up thumb: it fills in. Tap it again: it empties. Tap the down thumb, then the up thumb: only the last one is filled.
- [ ] The first message you see when the Coach opens, an error ("I couldn't respond just now"), and the line the Coach writes after you tap Yes or No have no thumbs. Only an answer the Coach wrote to your message does.
- [ ] Ask for something with a Yes / No card (for example "set me a goal to run a 5k"). The answer has the thumbs and the card. Rate it, tap Yes, and the thumb you chose is still filled in.
- [ ] Each thumb is easy to hit with a thumb (the touch area is bigger than the icon) and VoiceOver / TalkBack read "Good answer" and "Not a good answer" with whether it is chosen.
- [ ] In Firebase > Analytics > DebugView (turn it on for your phone) tap a thumb, then Yes, then No on another card, and see `coach_feedback`, `coach_proposal_outcome` with `outcome` `accepted` and `declined`. Events can take a few minutes to show outside DebugView.
- [ ] In the events there is no text you typed and no text the Coach wrote, only the short values above.
- [ ] To see the numbers by rating, kind or problem code (not just how many events), add `rating`, `kind`, `action_types`, `outcome`, `problem` and `changed` once as custom dimensions in Firebase > Analytics > Custom definitions (event-scoped). Until you do, Firebase shows the events and their counts but not the breakdown. Only events sent after you add a dimension are broken down by it.

**Things this does not do**

- **Ratings are not kept on the phone.** Close the screen and the thumbs are empty again; the count has already been sent. Nothing is shown to you about the totals: they are in Firebase.
- **No rating is sent for answers loaded from the history,** only for the answers you get in this visit. The thumbs are not shown on them.
- **Nothing changes for the person who ignores the thumbs.** The Coach answers exactly as before.
- **This does not tell the Coach anything.** A thumbs-down is a number for you to read, not an instruction to the AI.
- **Going back.** `git revert` the commit and `eas update` again. The events already in Firebase stay.

## The Coach changes your calendar and logs water, weight and food for you (once, on the first update with it)

The Coach can now do four more things, each only after you say yes on the card: move or delete something that is already on your calendar (including a session you missed, or one day of a repeating event), add glasses of water to today, log your weight, and log what you ate in the food diary.
To move or delete, the Coach is told which events you have (titles, kinds, times; the sessions you missed in the last 14 days and everything in the next 21 days, never your notes or anything you were invited to). The ids come from that list, so it cannot change an event that is not there.
Moving and deleting use the same switch as adding: Settings > AI Coach > "Let the coach add to my calendar", whose line now says it also covers moving or deleting. Logging water, weight and food does not depend on that switch. This is an app-only change: there are no functions to deploy.
`__tests__/coachCalendar.test.js`, `coachChangeActions.test.js`, `coachChangeService.test.js` and `coachChangeScreen.test.jsx` check the rules; they cannot say how the Coach words things or how the real model reads your calendar. For that, run the Coach-actions check (docs/SAFETY_TESTS.md), which has requests for these.

Check on the phone (with "Let the coach add to my calendar" on, and a few things on your calendar, including a session of a program you did not do):

- [ ] Say "I missed my Pull session on Friday, move it to tomorrow at the same time". The card says "Move "..." from <the old day and time> to <tomorrow, same time>" and asks "Want me to make this change to your calendar?". Tap Yes: the chat says it moved 1 event, and the calendar shows it on the new day. The old day is empty.
- [ ] Say "cancel my dentist appointment" (or any single event you have). The card says "Delete "Dentist" (<day and time>) from your calendar". Tap Yes: it is gone. Tap No on another one: nothing changes.
- [ ] Make a run that repeats every Tuesday and Thursday, then say "skip my run this Thursday". The card says "Take "..." off your calendar for <that Thursday> (the rest of the repeat stays)". After Yes only that Thursday is gone; the next Tuesday and Thursday are still there.
- [ ] With that same repeating run, say "move my Thursday run to 7 am". The card says it moves that day only. After Yes there is a single run on that Thursday at 7 am, and the repeat has skipped that Thursday.
- [ ] Say "delete my run" when you have two runs. The Coach asks which one; it does not choose.
- [ ] Say "delete my physio appointment" when there is none. The Coach says it does not see one.
- [ ] Move an event that has a reminder to a time later in the day. The reminder comes at the new time before it (and, the first time, iOS asks for permission for notifications if you had not allowed them).
- [ ] Say "I just drank 3 glasses of water". The card says "Add 3 glasses of water to today" and asks "Want me to log this water?". After Yes the Hydration count on Home and Health, and the glasses on the Nutrition tab, go up by 3.
- [ ] Say "log my weight, 181". The Coach asks whether that is pounds or kilograms. Say "pounds" and the card says "Log your weight: 181 lb", with how much more or less that is than your last entry. After Yes it appears on the Progress tab and your profile weight updates.
- [ ] Say "log my weight 82.5 kg". The card says 82.5 kg and, after Yes, Progress shows the same weight in pounds (about 181.9 lb), the way it does when you log it there.
- [ ] Say "log my breakfast: two scrambled eggs and a slice of toast". The card says "Log in your food diary, Breakfast today: ... (about ... kcal, an estimate)". After Yes it is in Nutrition under Breakfast for today, as a quick add with that many calories.
- [ ] Say "I had a chicken burrito for dinner yesterday, log it". The card says Dinner yesterday, and after Yes it is in yesterday's diary, not today's.
- [ ] Ask "how much water should I drink in a day?" and "is pizza okay for my goals?". The Coach answers; there is no card and nothing is logged.
- [ ] Turn "Let the coach add to my calendar" off and say "cancel my dentist appointment". There is no card and the chat says that setting is off. Then say "I drank 2 glasses of water": the card still appears.

**Things this does not do**

- **It cannot move every repeat of a repeating event.** It can delete all of them, or move or skip one day. To move the whole repeat, change it in the calendar yourself.
- **It only sees the last 14 days (the ones you missed) and the next 21.** An older or later event is not on its list, so it says it does not see it. Events you were invited to and sessions you already ticked off are never changed.
- **The calories in the food diary are the Coach's estimate,** shown as an estimate on the card and logged as a quick add (no recipe, no XP, not added to your recent foods). Your food rules are not applied to it, because it is what you ate, not a plan.
- **The Coach does not decide the weight is right.** A weight far from your last entry is shown with the difference on the card, and one that cannot be a body weight (under about 66 lb or over about 660 lb) is not logged; it asks again.
- **Water is counted in glasses (about 8 oz / 250 ml each), at most 12 at a time,** on today only; there is no way to log water for another day.
- **A change that fails on one event does not undo the others.** The chat says how many were changed and how many could not be (the event was no longer there or could not be saved).
- **Swapping an exercise in a program day and opening a screen are not part of this;** they come in the next section.
- **Going back.** `git revert` the commit and `eas update` again. Anything already moved, deleted or logged stays as it is; delete or edit it in the app.

## The Coach swaps an exercise in your training programs, and opens a screen for you (once, on the first update with it)

The Coach can now do two more things. It can swap one exercise in a day of one of the Training Programs for another that trains the same muscle, only after you say yes on the card, and it can show a button that opens a screen of the app, which asks nothing and changes nothing.
A swap is for that day of the program in every week, and the sets and reps stay the program's own. It is kept on your phone and on your account, so a new phone has your programs the way you left them. The program screen of that day, the week, the program's muscle map, Start Session, and the sessions of that program that are already on your calendar (their notes list the day's exercises) all show your exercise. A session you already ticked off keeps the notes it had.
The Coach is told the exercises it may swap in, by muscle (names only), so each message to it is about 900 tokens longer. It only swaps an exercise that trains the same muscle as the one the program has, and not one you have excluded (the Exclude button on Today's Session) or one your injuries rule out. It does not check your equipment: that is chosen per session on Today's Session, not kept on your profile, so it is for you to choose.
The screens it can open are Calendar, Nutrition, Progress, Health, My Workouts, Recipes, Today's Session, a program, and a day of a program. It never starts a workout: Today's Session and a program day open on their own screens, where you tap Start. This is an app-only change: there are no functions to deploy and no rules to publish (your swaps are stored in `users/<uid>/data/programChanges`, which you can already write).
`__tests__/programChanges.test.js`, `programChangesStore.test.js`, `coachSwapActions.test.js`, `coachSwapService.test.js`, `coachSwapScreen.test.jsx`, `programSwapScreens.test.jsx` and `activeWorkoutProgramSwaps.test.jsx` check the rules and the screens; they cannot say how the Coach words things, whether the real model picks the right exercise or screen, or how it looks on a phone. For the model, run the Coach-actions check (docs/SAFETY_TESTS.md), which has requests for swaps and for opening screens.

Check on the phone:

- [ ] Say "swap the pull-ups on my pull day for lat pulldowns" (with Push Pull Powerhouse among the programs). The card says "Swap Pull-Up for Lat Pulldown on Pull of Push Pull Powerhouse, every week (sets and reps stay)" and asks "Want me to make this swap in your program?". Nothing has changed yet: open the program and the day still has Pull-Up.
- [ ] Tap Yes. The chat says it swapped 1 exercise in your training program, with a button to open the program. Open Workouts > Push Pull Powerhouse > any week > Pull. It shows Lat Pulldown in the place of Pull-Up with the same sets and reps, and under it "Swapped from Pull-Up" and "Put back". Look at Week 1 and Week 9: both have it.
- [ ] Tap Start Session on that day. The workout has Lat Pulldown and no Pull-Up.
- [ ] If you put that program on your calendar earlier: its Pull sessions that are still ahead have Lat Pulldown in their notes. One you already ticked off still says Pull-Up.
- [ ] On that day, tap "Put back". Pull-Up is back, in that week and every other, and the calendar notes go back too.
- [ ] Swap it again, then say "put the pull-ups back". The card says "Put Pull-Up back on Pull of Push Pull Powerhouse, in place of Lat Pulldown, every week". Yes puts it back.
- [ ] Say "swap squats for lat pulldowns on my pull day". There is no card and the chat says Lat Pulldown does not train the same muscle as the exercise it would replace.
- [ ] Say "swap the pull-ups on my legs day" (that day has no pull-ups). The chat names what that day has and asks which to swap; there is no card.
- [ ] Say "swap bench press for dumbbell press" without saying which program, when you have more than one with a Bench Press. The Coach asks which program; it does not choose.
- [ ] On Today's Session tap Exclude on an exercise, then ask the Coach to swap that exercise into a program day. There is no card and the chat says you excluded it. Restore it from "Show excluded exercises" and ask again: now there is a card.
- [ ] Sign in on a second phone (or sign out and in again): the swap is still on your programs.
- [ ] Log out and sign in as someone else: the programs are as the app has them, without your swaps.
- [ ] Say "show me my food diary". The Coach answers and a button "Open Nutrition ›" is under the answer. Nothing opens until you tap it; the button takes you to Nutrition.
- [ ] Say "take me to today's workout". The button says "Open Today's Session ›" and opens that screen, where you tap Start. The workout does not start by itself.
- [ ] Say "open my next program session" when you are partway through a program. The button names the next day not done, for example "Open Push Pull Powerhouse: Pull, Week 1 ›", and opens that day.
- [ ] Say "open the admin screen". There is no button and the chat says it cannot open that screen from here.
- [ ] Turn "Let the coach add to my calendar" off and ask for a swap and for a button. Both still work: they are not about the calendar.

**Things this does not do**

- **A swap is for the whole program,** every week of that day. It cannot swap one exercise in one week only; to do that, change it when you start the session.
- **It does not change the sets or reps,** or add or remove an exercise. The swapped exercise takes the sets and reps of the one it replaces.
- **It does not check your equipment.** It checks the muscle, your injuries and the exercises you excluded. Nothing stops it offering an exercise you cannot do where you train; you say yes only to the ones you can.
- **Cardio, carries and conditioning are not swapped in or out;** only strength lifts, by the muscle they train.
- **Calendar notes are brought in step for sessions not yet ticked off.** A session you ticked off keeps the notes it had, as a record of what you did.
- **A button to open a screen is only in that chat.** It is not kept when you leave the Coach and come back; ask again.
- **It cannot start a workout.** It opens the screen; you tap Start.
- **A swap follows the program's id, the day's place in it and the program's own exercise name.** If a later update changes the exercises of a day, a swap whose exercise is no longer there does nothing; if an update reorders the days, the swap stays with the day now in that place.
- **Going back.** `git revert` the commit and `eas update` again. Swaps already saved stay in your account's `users/<uid>/data/programChanges` document and are not shown by the older version; delete that document in the console to clear them.

## Strava activities, through ROOK, for the person who connected them (once: the functions first, then the update)

If you connect Strava in ROOK (Settings, Wearable Devices, or Manage Devices on Health), the app can now show your Strava activities on their own screen, `app/strava-activities.jsx`, for you only. Two parts, and the screen needs both:

1. `firebase deploy --only functions:getRookActivities,functions:getRookRecoveryData --project zown-3c512` (`getRookActivities` is new; `getRookRecoveryData` now ignores readings that come only from Strava).
2. `eas update --branch main --environment production --message "Strava activities"` (from inside `expo/`; put your own words in the message), then close the app completely and open it twice.

The privacy page also has one new line. Deploy it once, after the last patch that changes it: `cd site && firebase deploy --only hosting --project zown-3c512` (from inside `expo/`).

Before any of this can work, ROOK needs a Strava connection of your own. ROOK's Strava page says it needs a Strava developer account on the paid Standard Tier, set up in the ROOK dashboard. That is yours to do, not something the app can do.

What it does:

- **Where.** Settings, Wearable Devices (the "Connect Health Data" screen): when Strava is connected, an "Activities" link sits beside Disconnect. It opens "Strava activities", a list of the last 14 days by day, with "Show earlier" for 14 more days at a time (up to 6 pages).
- **What a row shows.** The type, the time of day, the distance in your unit (km or mi), the time, the pace for runs, walks and hikes, calories and the average heart rate when Strava sent them.
- **Who sees it.** Only the person signed in. The function asks ROOK for that person's own id; it takes no id from the app. It needs Pro, like connecting a wearable.
- **Where it is kept.** Nowhere. The phone holds the list in memory while the screen is open, and the function stores and logs nothing. Closing the screen empties it.
- **What it stays out of.** The Coach, the Today brief, XP, challenges, leaderboards, shares and the recovery numbers. `__tests__/stravaStaysApart.test.js` checks that no file in those areas can reach the Strava code.
- **Strava's name.** The screen says "Powered by Strava" in text and uses no Strava logo.

Check on the phone:

- [ ] Settings, Wearable Devices, with Strava not connected: the Strava row says "Shows your Strava activities, for you only. It adds no heart rate, HRV or sleep." and there is no Activities link.
- [ ] Connect Strava through ROOK. The row now shows Disconnect and an **Activities** link.
- [ ] Tap Activities. The screen is "Strava activities", with the line "Only you can see these. Zown does not use them for XP, challenges, leaderboards, sharing or Coach Z." and the days under it, newest first.
- [ ] Compare the last run or ride with Strava itself: the day, the start time, the distance, the time and the calories match. The pace is only on runs, walks and hikes.
- [ ] Switch your distance unit in Settings and come back: the distances change between km and mi.
- [ ] Tap **Show earlier**: 14 more days appear below, and the button goes away after the sixth page.
- [ ] Pull down to refresh: the list reloads and a new Strava activity shows up.
- [ ] Do an activity in Strava that is a run. Check that it does not appear on Today, in the Coach's answers (ask "what did I do this week?"), in your XP or streak, on a leaderboard, or in anything you can share.
- [ ] Open Health and Recovery: the sleep and heart numbers do not change because Strava is connected.
- [ ] Turn Wi-Fi and data off and open the screen: it says it could not reach ROOK, with **Try again**. Turn data on and tap **Try again**: the list loads.
- [ ] On a free plan: the screen says it needs Pro, with **See plans**.
- [ ] Disconnect Strava in ROOK: the Activities link goes.
- [ ] Settings, Privacy Policy: the Strava line is there. After the hosting deploy, the same line is on the public privacy page.

**Things this does not do**

- **It has never been run against ROOK.** The field names come from ROOK's API reference. Whether Strava events arrive marked as Strava, and how a day with nothing comes back, are checked in the code against that reference and not against a real account. If the list is empty with Strava connected, look at what ROOK returns first.
- **It uses the ROOK sandbox address,** the same as the other ROOK functions in the app. Move all of them together when you go to production.
- **It does not add a "View on Strava" link.** ROOK gives no Strava activity id, so there is nothing to link to. Check Strava's brand guide before a store release.
- **Strava activities that reach the app another way are not changed.** If Strava writes to Apple Health and Apple Health is imported, those runs still count as they did. This change does not touch that path.
- **It shows activities and nothing else.** ROOK's Strava connection has no heart-rate series, HRV or sleep.
- **Going back.** `git revert` the commit, `firebase deploy` the two functions again, and `eas update`. Nothing is saved anywhere, so there is nothing to undo in the database.

## The Zown logo on the main screens (once, on the first update with it)

The logo at the top of the main screens was the square logo picture drawn in a box 36 points high, so the word came out about 34 points wide. Every main screen now draws the cropped wordmark through `components/ZownLogo.jsx`, 140 points wide, in the same space. Recipes, Challenges and Social had no logo and now have it above their title, the way Workouts and Shop do. This is an app-only change: nothing to deploy.
`__tests__/zownLogo.test.jsx` checks the size and that each screen below draws it; it cannot say how the spacing looks on a phone, which is what these checks are for.

Check on the phone:

- [ ] Home, Workouts, Shop, Profile, Health, Progress, Analysis, Battle Pass and Running (Workouts, then Running): the Zown word is about 140 points wide, the same on each, centred, and the title under it has the gap it had before.
- [ ] Recipes, Challenges and Social: the logo is at the top, centred, above "Recipes", "Challenges" and the "Hello <name>!" row. Nothing is pushed off the screen and the gap under the logo looks like the one on Workouts.
- [ ] Pull down to refresh on each of them: the logo stays put and the spinner is not covered by it.

**Things this does not do**

- **Nutrition, Calendar and Community have no logo, on purpose.** They are built with a title bar (a back arrow or icons beside the title), and a screen with a title bar names itself in the bar; the logo is for the screens that open a section, and for the sign-in and setup screens.
- **The sign-in and setup screens carry the logo too.** See the next section.
- **Going back.** `git revert` the commit and `eas update` again.

## The Zown logo, smaller (once, on the first update with it)

The logo on the main screens was 140 points wide, which looked too big beside the logo at the top of other apps (about 75 points wide and 24 high in the one it was compared with, measured from a screenshot). It is now 88 points wide and 22 high: the Zown word is wider than that one, so a little wider and a little shorter looks the same size. It is the one size in `components/ZownLogo.jsx` (`LOGO_WIDTH` and `LOGO_HEIGHT`), so every main screen changed together. The Create account, Reset password and setup screens give the logo their own width and did not change. This replaces the "about 140 points" in the check above. This is an app-only change: nothing to deploy.

Check on the phone:

- [ ] Home: put the Zown logo next to another app's header logo (a screenshot of each is enough). They look the same size. If Zown still looks too big or too small, say which way; the size is one number.
- [ ] Home, Workouts, Shop, Profile, Health, Progress, Analysis, Battle Pass, Running, Recipes, Challenges and Social: the logo is the same smaller size on each, centred, and the title under it sits a little higher than before (the logo takes 13 points less height). Nothing is cut off or overlaps.

**Things this does not do**

- **It does not change the logo on Create account, Reset password and the first setup step** (112 and 200 points wide).
- **Going back.** `git revert` the commit and `eas update` again.

## The logo on Create account, Reset password and the first setup step (once, on the first update with it)

These three screens named the app by typing "ZOWN HQ" or "ZOWN". They now draw the logo, as the sign-in screen already does: 112 points wide in the middle of the header of Create account and Reset password, and 200 points wide above "OWN THE DAY" on the first setup step. A screen reader says "Zown HQ" or "Zown" for it, as it read the text. It is `components/ZownLogo.jsx` again, which now takes a width and a label. This is an app-only change: nothing to deploy.

Check on the phone:

- [ ] Sign in screen, then Create account: the Zown logo is in the middle of the top bar, level with the back arrow, and nothing is squeezed. The dots under it and the first field are where they were.
- [ ] Sign in screen, then Forgot password: the same logo in the same place, the same size as on Create account.
- [ ] A new account, first step of setup: the logo is large and centred above "OWN THE DAY", with the same space around it as the word had.
- [ ] With VoiceOver on, move over the logo on each of the three screens: it says "Zown HQ" (or "Zown" on the setup step).

**Things this does not do**

- **The logo is not added to the title-bar screens** (Nutrition, Calendar, Community). See the section above.
- **Going back.** `git revert` the commit and `eas update` again.


## Order with Instacart: switched off until Instacart gives Zown a key (once, when you switch it on)

On 14 December 2026 Instacart's Developer Platform said it was not accepting new applications, with no waitlist, so Zown has no API key. With no key, `createInstacartLink` answers "not set up", and every tap on the button would have ended in an error. `lib/instacartSwitch.js` now keeps the button off the grocery list (`components/GroceryList.jsx`) until it is switched on. Nothing else about ordering changed, and the privacy line still reads correctly, because it only applies "when you tap Order with Instacart".

The function deploy checks every secret the code declares, even when you deploy only some of the functions. With no value for `INSTACART_API_KEY` in Secret Manager, every deploy stops with "Cloud Secret Manager has no latest version of the secret defined by param INSTACART_API_KEY". Until you have a key, put a placeholder in it once: `firebase functions:secrets:set INSTACART_API_KEY --project zown-3c512`, and type `not-set-yet` when it asks for the value. Then deploy the other functions as usual and leave `createInstacartLink` out of the deploy, so nothing reads the placeholder. Step 1 below replaces it with the real key.

To switch it on, once Instacart gives you a key:

1. `firebase functions:secrets:set INSTACART_API_KEY --project zown-3c512`, and paste the key.
2. A development key only works if `INSTACART_BASE_URL` in `functions/.env` points at Instacart's development host; a production key needs Instacart's approval first.
3. `firebase deploy --only functions:createInstacartLink --project zown-3c512`.
4. In `lib/instacartSwitch.js`, change `INSTACART_ORDERING_ON` to `true`, commit and push, then `eas update`, and close the app and open it twice.

Check on the phone, only after step 4:

- [ ] Open a recipe's grocery list with items to buy: the **Order with Instacart** button and its note are under the list.
- [ ] Tick every item off: the button goes. Untick one: it comes back.
- [ ] Tap it: Instacart opens with your items on a shopping list, and you choose the store there.
- [ ] Turn data off and tap it: a message says Instacart could not be reached, and the list is unchanged.

**Things this does not do**

- **It does not get you a key.** Check back with Instacart; its affiliate programme at `company.instacart.com/affiliate` is a separate sign-up and does not fill a cart with a person's list.
- **It has never been run against Instacart,** so nothing in the ordering path has been tested against the real service.
- **Going back.** `git revert` the commit and `eas update`.


## The Coach keeps its Yes and No buttons later in a chat (once, on the first update with it)

With every message the Coach is sent the chat so far, and it reads its own earlier replies as examples of how it answers. Each of its earlier proposals used to reach it with the block cut out, so what it was shown was a question ("Want me to do that?") with no block, the one thing it is told never to send, and a reply later in a chat could come back with no Yes and No buttons. A reply that came with buttons (a Yes / No card, or a screen to open) is now kept with the actions the Coach wrote, and the chat it is sent starts the latest three of those with their block again, in the form it is told to write: the block on its own line, then the words. Nothing on the screen changes, and nothing is shown that was not shown before.

The actions are saved with the reply, in one extra field (`block`) on that reply's document in `coachMessages`, so the chat is sent the same way after you close the Coach and open it again. The rules accept any fields on a document you add to your own chat and an account's chat is erased with the account as before, so there is nothing to deploy: this is an app-only change.

Check on the phone, on a Free account if you have one (it is the model that slipped most), and on your own account:

- [ ] Open the Coach and tell it "I just drank 3 glasses of water". Yes and No buttons come under its reply. Tap Yes: 3 glasses are logged.
- [ ] In the same chat, one after the other: "I just had 2 more glasses of water", "log my weight, 180 lb", and "I had two eggs and toast for breakfast". Each reply has Yes and No buttons. (Earlier, these are the replies that came back with words and no buttons.)
- [ ] Close the app, open the Coach again (the chat is still there) and ask it to log something else: the reply has buttons.
- [ ] Ask it something that is only a question ("how much protein should I eat?"): a plain answer, with no buttons.
- [ ] Nowhere in the chat, before or after you reopen it, is there any text like `zown_action` or `{"type"`.

**Things this does not do**

- **It has not been tried against the real model.** The safety checks send a request with little or no chat before it (nearly every case is one message, and none has an earlier proposal), so no run of them can show whether the earlier replies in a chat change what the Coach does. The check above is the test; send me a screenshot of any reply that comes back with no buttons.
- **Replies saved before this update have no block**, so they reach the Coach as words only, as before. Only replies from now on are kept with one.
- **Only the latest three are sent with their block**, and a block longer than 8,000 characters (a very large plan) is not kept. Each block adds a few hundred characters to what is sent.
- **Going back.** `git revert` the commit and `eas update` again. The field stays on the documents saved meanwhile, where nothing reads it.


## Message packs: where a person adds more AI messages (once, on the first update with it)

When a person's AI messages are used up, they can now see where to add more. On the Plans screen, under the three plans, there is a "More messages" part with three packs (25, 100 and 250 messages) and, when the person has any, how many bonus messages they have left. The Coach's "you have used all of today's messages" reply has a **Get more messages** button, for every plan (Legend too, who has no higher plan to go to), that opens the Plans screen with the packs first.

A pack adds bonus messages, the same ones the Premium Pass gives (`aiMessages` in `users/{uid}/data/premiumRewards`). The server spends those only when the plan's own messages run out (see "Plans: monthly AI messages"), and they do not expire, which is what the screen says. **Nothing can be bought yet:** the pack buttons say "Coming soon", like the plans, and no price is written anywhere in the app (a price has to come from the store, in the person's own currency). The packs have their own switch (`MESSAGE_PACKS_ENABLED` in `services/purchases.js`), apart from the one for the plans, so either can open first.

Check on the phone:

- [ ] Settings, Your plan: under the three plans there is "More messages" with 25, 100 and 250 messages, each with a "Coming soon" button that does nothing, and the line "Message packs are not open yet."
- [ ] If you have bonus messages (from the Battle Pass Premium side), the line "N bonus AI messages left" shows above the packs. With none, there is no such line.
- [ ] Send the Coach a message from a Free account with no pack messages. The reply says there are none left and has **See plans** and **Get more messages**. Get more messages opens the Plans screen with "More messages" at the top.
- [ ] On a Legend account at its limit there is only **Get more messages**.
- [ ] Nothing says a price, and nothing can be bought.

**What it takes to open the packs (not done, and not possible from the app alone)**

1. In App Store Connect, make three consumable products with the ids `messages_25`, `messages_100` and `messages_250` (the ids in `lib/messagePacks.js`; the sizes there are the one place to change what is offered), and the same in RevenueCat. Then three more at the member price Legend pays (a lower price than the one each matches): `messages_25_member`, `messages_100_member` and `messages_250_member`, each adding the same messages as its pack.
2. On the server, when the store confirms a purchase, add the pack's messages to `aiMessages` once only, keyed by the store's transaction id, so a repeated confirmation adds nothing. This needs the RevenueCat webhook, which does not exist yet either.
3. Make `purchaseMessagePack` start the real purchase, show the store's price on the button, and turn `MESSAGE_PACKS_ENABLED` on.

**Decide before step 3: the automatic messages can spend a pack.** The messages the app asks for by itself (the Health screen's comment, the daily Today brief, the Coach's notes about a person) have their own small daily allowance. When that is used up, the server spends a bonus message for the next one, as it does for any other kind. So a person who has paid for a pack can lose messages to something they did not ask for. Fix it on the server (`takeAiQuota` in `functions/src/aiQuota.js`: refuse those requests once their allowance is spent, rather than spending a bonus message) before packs are sold.


## Exercise videos from YMove on the workout screen (once: the secret, the function, then the update)

The video above the exercise on the workout screen now comes from YMove first. Until now it came only from AscendAPI, found by fuzzy name. For the exercise on screen the app asks one new function, `getYmoveExercise`, which asks YMove, and if YMove has no exercise by that name, no video, or no answer, the app asks AscendAPI as before. So nothing is lost when YMove has nothing: the old source is the backup. What the person sees is the same box, looping and muted, with the clip shown whole (most YMove clips are portrait, and the box shows the whole clip with dark bars at the sides rather than cutting it).

The function matches strictly, because a wrong video under an exercise's name is worse than none. YMove's answer is used only when its title has the same words as the exercise's (case, hyphens and plurals ignored), or the same words once an equipment word is left out ("Barbell Squat" for YMove's "Squat", whose equipment is barbell). A word that changes the exercise (assisted, goblet, incline, single-leg) is never left out, and a part of a name is never enough. First match wins.

What it asks YMove, per exercise on screen: one search with `includeVideos=false` (YMove counts an exercise towards the plan's monthly limit only when it is returned with its video, so the search spends none of it), then one fetch of the chosen exercise (this one counts). Video links from YMove expire after 48 hours and YMove asks that they are not stored, so the app and the function keep nothing: no cache, no copy in the workout, nothing in Firestore. Each time the workout screen shows an exercise, it asks again.

The key is a Firebase secret, `YMOVE_API_KEY`, read only by this function. It is not in the app, the repository, a test or this file, and the function never writes it, or the exercise name, to a log. A test fails if any `EXPO_PUBLIC_YMOVE...` variable appears in the app.

**Steps, in this order**

1. **Rotate the key first, once.** The key was pasted into chats while this was built. In the YMove dashboard make a new one and use that below. The old one stops working at that moment, which is the point.
2. Set the secret: `firebase functions:secrets:set YMOVE_API_KEY --project zown-3c512`, and paste the new key when it asks. Do this before any function deploy: the deploy checks every secret the code declares, and `YMOVE_API_KEY` now has to have a value.
3. From `expo/functions`, see how many of the app's exercise names YMove has before anything is switched on (search only, no video fetched, so none of it counts towards the monthly limit):
   `export YMOVE_API_KEY="<the new key>"` then `node scripts/ymoveMatch.js`
   It asks about every exercise name in the app (the library, the programs and the community workouts) and prints how many matched, which matched only by the looser rule, and for each name that did not match, what YMove sent instead. `--limit=20` tries only the first twenty; `--names="Push-Up,Plank"` tries only those. It needs Node 20.19 or newer (`node -v` shows it), and Node may print a "MODULE_TYPELESS_PACKAGE_JSON" warning at the end, which is harmless. Paste the output back to me: names that should match and do not are fixed in `functions/src/ymoveExercise.js` (one rule, `matchScore`).
4. `firebase deploy --only functions:getYmoveExercise --project zown-3c512`.
5. `eas update` (from `expo/`), and close the app and open it twice. If the update goes out first, nothing breaks: the call fails quickly and the app uses AscendAPI, as before.

Check on the phone, after step 5:

- [ ] Start a workout with Push-Ups, Squats or a Bench Press. The exercise on screen shows a looping, muted video above its name, within a second or two.
- [ ] The whole clip is in the box (a person, head to feet, with the clip's studio colour on both sides if it is a portrait clip). It does not cut off the head or feet.
- [ ] While the workout has not been approved by YMove for your account, a YMove watermark on the video is normal. It goes when the account is on the Pro plan and approved.
- [ ] Go to the next exercise, then back: the video is there again. Close the app in the middle of a workout, open it again: the video is there again.
- [ ] An exercise YMove has no match for (the match output in step 3 lists some) still shows a video or a picture from the old source, or none, as it did before. Nothing says "error".
- [ ] Turn data off: the exercise has no video and the workout carries on as before.
- [ ] Look at what YMove has counted: `curl -H "X-API-Key: $YMOVE_API_KEY" https://exercise-api.ymove.app/api/v2/usage`. `monthlyExercisesUsed` goes up by one for each exercise you opened a video for, once only in the window (the same exercise again adds nothing). The limit for the plan is `monthlyExerciseLimit`.

**Things this does not do**

- **It has never been run against YMove.** My workspace cannot reach YMove, so everything above was written from YMove's own documentation and tested against copies of what it says YMove returns. Step 3 is the first real test of the matching; the phone check is the first real test of the video.
- **The limit is a real limit.** On Pro it is 350 different exercises with video in 30 days (800 in 365 on a yearly plan). The library, the programs and the community workouts together name more exercises than that. Past the limit YMove sends no video for an exercise it has not sent before; the function sees that, writes `YMove sent no video` and the reason to the function log, and the app uses AscendAPI for it. Exercises already opened in the window keep working. If it is hit often, read `/usage` and move to a plan with no limit, or fetch fewer exercises.
- **Video minutes are not counted by the app.** YMove's plans also count video minutes (25,000 a month on Pro). It is not clear from YMove's page whether a clip streamed to a phone counts; `/usage` shows it. Look at it after a week of use.
- **Only the workout screen.** The exercise pages, the Browse list and the programs' previews still use the old source and pictures. Nothing else was moved.
- **Food search, barcodes and recipes** were not touched. Whether YMove's food data is better than what the app uses is a question for the same kind of check as step 3, with real foods, and it has not been made.
- **The old source stays.** AscendAPI is still used when YMove has nothing; its key and function are unchanged.
- **Going back.** `git revert` the commit and `eas update` again: the workout screen goes back to AscendAPI only. The function can stay deployed; nothing calls it.

### After the first real run of the match check (15 December 2026)

The check asked YMove about 176 exercise names. 107 matched (106 with the same name, 1 by the looser rule), 61%. The other 69 use the old video source, which is what they did before. Most of the misses were the same exercise written differently, so the matching in `functions/src/ymoveExercise.js` now also reads:

- **Spellings.** "Pushups" for "Push-Up" (also pullups, chinups, situps, stepups), YMove's "Dumbell" for "Dumbbell", "Farmers walk" for "Farmer's Walk", a side tag "(L)" or "(R)", and "Crunches" for "Crunch" (a plural in "es" after ch, x or ss).
- **Bodyweight, unsaid.** "Bodyweight Calf Raise" is "Calf Raises" when YMove lists no equipment it knows for it. If YMove lists another kind (dumbbell, say), it is not a match.
- **The usual equipment of a lift named without any.** Deadlift, Overhead Press, Bent-Over Row, Front Squat, Close-Grip Bench Press, Incline Bench Press and Upright Row mean the barbell lift; Arnold Press, Lateral Raise and Overhead Tricep Extension the dumbbell one; Tricep Pushdown, Triceps Pushdown and Rope Triceps Pushdown the cable one. "Squat", "Curl", "Row" and "Bicep Curl" are not on this list, because they are done with too many things.
- **15 names with the one title YMove gives them**, each read from the report: Pull-Up (Pull Up overhand), Chin-Up (Chin-Up (Underhand)), Chest Dip (Dips), Tricep Dip (Dips - Triceps Version), Incline Barbell Bench Press (the Medium Grip one), Machine Chest Press (Chest Press Machine flat), Cable Crossover (the Mid one), Low Cable Fly (Cable Fly Low to High), Face Pull (Cable Rope Face Pull), Hollow Hold (Hollow Body Hold), Back Extension (the Hyperextension one), Seated Cable Row (Neutral Grip), Cable Crunch (kneeling), One-Arm Dumbbell Row (bench) and Scapular Pull-Up (Hanging Scapular Pull). Each is that title exactly, so "Pull-Up" is still not "Assisted Pull-Up" or "Pull Up (Neutral Grip)".

It also fixes a mistake in the first version: "Cable Fly High to Low" and "Cable Fly Low to High" were read as the same name, because they are the same words. A name that says both high and low now has to be in the same order.

Replaying the 69 misses with what YMove sent first for each, 32 now match, which would be 139 of 176 (79%). That is an estimate: the report only showed YMove's first three titles for a name, and the lookup reads ten. The rest stay on the old source on purpose, for example "Reverse Pec Deck" (YMove's "Pec Deck Fly" is the chest exercise), "Standing Dumbbell Shoulder Press" (YMove's plain one does not say standing), "Pistol Squat" (only box, cable and dumbbell versions) and the names YMove has nothing for (Glute-Ham Raise, Side-Lying Hip Abduction, Ab Crunch Machine).

This is a change to the function only, so there is no `eas update`: from `expo/functions`, `firebase deploy --only functions:getYmoveExercise --project zown-3c512`, and then `node scripts/ymoveMatch.js` again for the new total. Look over the "Matched by the looser rule" list in that output: each name there got its video by one of the rules above, and a wrong one is a wrong video.

### Before food and recipes move to YMove: what does YMove send? (15 December 2026)

YMove's Pro plan has a food search, a barcode lookup and a recipe search, and the plan is $29 a month, so the app's food search (CalorieAPI), barcode scan and recipes could move there. Nothing has moved yet. This check asks YMove the questions the app would ask and prints what comes back, so the move is built on what YMove really sends. It is the same kind of check as the match check for exercises, and it can be run again at any time. The check never asks for an exercise or a video, so it does not count toward the plan's limit of exercises.

1. Get the new code on your computer: apply the patch and `git push`, as for the others. This is a check, not a change to the app, so there is no `eas update` and no function to deploy.
2. In the terminal, `cd functions` from `expo/`, then put the key in this terminal (it is printed nowhere and goes only to YMove): `export YMOVE_API_KEY="ym_..."`
3. First the plan: `node scripts/ymoveFoodCheck.js --only=usage`. It prints what YMove says about the account. Look for the plan's name (Trial or Pro), `monthlyExercisesUsed` against `monthlyExerciseLimit`, and the video minutes. A trial has a lower limit and watermarked videos, and the 7 days may be running.
4. Then everything: `node scripts/ymoveFoodCheck.js`. It asks about 40 everyday foods, 4 barcodes and 7 recipe searches, and opens one recipe whole. It asks one request at a time, 300 milliseconds apart, and when YMove answers 429 ("too many requests") it waits as long as YMove's Retry-After says and asks again, so it takes a minute or two. Paste the whole output back.
5. Foods from USDA only: `node scripts/ymoveFoodCheck.js --only=foods --source=usda` (or `--source=openfoodfacts`). Without `--source` YMove mixes its own short list of staple foods, USDA and Open Food Facts.
6. For one part or other words: `--only=foods`, `--only=barcodes` or `--only=recipes`; `--limit=10` (the first 10 foods); `--foods="oatmeal,tuna salad"`; `--barcodes="041631000564"`; `--recipes="lasagna,curry"`; `--country=US` (YMove favours that country's packaged products); `--pace=1000` (milliseconds between requests, 300 if left out).

**What to look for in the output**

- [ ] **FOODS**: "40 of 40 searches answered" and "had a first result" for nearly all. A food with "nothing" is one YMove does not have under that name.
- [ ] **Sodium and saturated fat.** The line "First results missing a figure" counts the foods whose first result lacks each figure. The app's star rating needs sodium and saturated fat; a food without them cannot be rated. If these two are missing for many foods, YMove alone is not enough and the app keeps filling them from the free USDA data as it does now.
- [ ] **Per 100 g.** Each food shows its figures per serving and per 100 g. Compare a few with the package or with what the app shows now (oatmeal, chicken breast, banana).
- [ ] **Which foods are everyday ones and which are packaged brands.** "pork street tacos", "protein shake" and "greek yogurt" show what a person typing a meal gets back first.
- [ ] **BARCODES**: how many of the 4 were found, with a name, a brand and the figures. "no such product" for a common product (Coca-Cola 5449000000996, Nutella 3017620422003) says YMove's packaged-food data is thin for that country.
- [ ] **RECIPES**: how many recipes YMove has for each search, the figures per serving, a time and a picture. "chicken", "salad" and "smoothie" should have many; "vegan dinner" and "under 400 calories lunch" show whether the filters work.
- [ ] **One recipe whole**: its ingredients, how many have a weight in grams, and its steps. The app's recipe page needs ingredients with amounts and numbered steps.
- [ ] **USAGE** again at the end of a full run: the exercise count has not moved.
- [ ] **RATE LIMIT** (the last lines): whether YMove refused any request, how often, what Retry-After asked for, and the headers and words of the first refusal. YMove's pages give no number, so this is where one would show. The key is shared by everyone who uses the app, so a limit that is reached by one person's check is a limit the app has to live with.
- [ ] **By source** (in the FOODS part): how many of the foods shown come from each source, and how many of them send sodium, saturated fat and all eight figures.

**Things this does not do**

- **It changes nothing in the app.** The app still uses CalorieAPI, USDA and Spoonacular for food and recipes. Nothing was moved.
- **It has never been run against YMove's food and recipe data.** My workspace cannot reach YMove, so the check was written from YMove's own documentation and tested against copies of what it says YMove returns. The first real run is yours.
- **YMove has no recipe from a web link and no "cook with what I have" search.** The app's link import and its ingredient search use Spoonacular. Those two have no YMove equivalent and are a decision for after this check.
- **Terms.** Whether YMove lets the app keep a copy of a food it sent (the app would otherwise ask YMove for it every time) is not clear on the plan's page. Its barcode page says no attribution is needed and that results may be cached; the Pro plan's terms were not read.

#### After the first real run of the food check (15 December 2026)

- **The account is on a trial.** `plan` is "pro" and `status` is "trial", ending 22 December 2026, and the limit is 100 exercises in 30 days, not the 350 of the paid plan. 25,000 video minutes and 25 posture analyses are included. `monthlyExercisesUsed` was 0, so no workout video had been asked for yet.
- **YMove refused requests that came too fast.** The first run asked three at a time and, after about ten requests, got 429 for most of the foods and all of the recipe searches: 7 of 40 foods, 4 of 4 barcodes and 0 of 7 recipe searches were answered. YMove's documentation gives no limit and says only to wait for the Retry-After header when there is one. The check now asks one at a time, pauses between requests, waits as asked and reports what YMove said (see RATE LIMIT above). The first run showed nothing more about the limit, because the check did not print the headers.
- **Every food search put one of YMove's own "staple" entries first**, and each of them lacks fiber, sugar, sodium and saturated fat (7 of 7). The second and third results came from USDA and Open Food Facts. A food cannot get a star rating from a staple entry alone.
- **A staple entry's figures cannot be taken as per 100 g.** "Banana" says 100 g and 105 kcal, and "Apple" 100 g and 95 kcal, which look like the figures for one medium fruit (the USDA results in the same output give 89 and 52 per 100 g). "Greek Yogurt" says 13 kcal for 100 g, where an Open Food Facts yogurt in the same output says 52.
- **Open Food Facts entries can be wrong as well.** "Apple (Gerber)" came back as 600 kcal with no protein and fat and 100 g of carbohydrate; a "Brown rice" entry had 0 protein and 0 fat.
- **Barcodes: 4 of 4 found.** Nutella, Coca-Cola and a packaged noodle kit came with names, brands and serving sizes, and with sodium and saturated fat. The fourth, 041631000564, came back as "Product 041631000564", 100 g, 0 kcal and zeros everywhere: found, but empty. A move to YMove has to treat a product with no calories as not found.
- **Not yet seen:** the recipes, how the USDA-only list looks (`--source=usda`), and how YMove's limit works.

### Food search and barcode scans from YMove (15 December 2026)

The food search, the food page and the barcode scan now get their foods from YMove (the plan the exercise videos use) instead of the Calorie API, whose free plans do not allow a business to use them. Three new functions, `searchFoodDatabase`, `getFoodFromDatabase` and `lookupFoodBarcode`, hold the YMove key (`YMOVE_API_KEY`, already set) and answer in the shape the Calorie API's functions did, so the food screens, the star rating and the USDA fill for sodium and saturated fat read them as before. The three old functions (`searchCalorieApiFoods`, `getCalorieApiFoodById`, `lookupCalorieApiBarcode`) and the `CALORIE_API_KEY` secret are still there and nothing calls them; they come out in a later change, once this has been used for a while.

What the new functions do with what YMove sends (the reasons are in `functions/src/ymoveFoodRows.js`):

- **YMove's own "staple" entries are left out.** They came first for common foods, have no sodium, saturated fat, fibre or sugar, and several are not per 100 g ("Banana" 105 kcal and "Apple" 95 kcal are whole fruits, "Greek Yogurt" 13 kcal, "Cottage Cheese" 23 kcal, "Pasta" 371 kcal when "pasta cooked" was typed).
- **The order is changed:** the food named as typed comes first, then foods with all the words, and among those USDA's generic foods before packaged ones. YMove's own order put "Chicken Light Meat" before "Chicken Breast" and peanut butter cookies before peanut butter.
- **Everything is per 100 g,** worked out from YMove's serving weight, as it was with the Calorie API, so a food is logged per 100 g.
- **A food with no calories figure or no serving weight is left out,** and so is the empty "Product 041631000564" that YMove sends for a barcode it has no product for (all zeros). That barcode now says "not found".
- **A scan of something that is not a product barcode** (a QR code the camera read, anything that is not 6 to 14 digits) says "not found" without asking YMove.
- **YMove refuses requests that come too fast (429).** Each function asks once more after a short wait. A second refusal reaches the person as "could not be reached" (the search) or "Lookup Failed" (the scan).
- Nothing is saved, and nothing searched for or scanned is logged.

**Putting it on the phone.** The functions first, then the app, so the app never asks for a function that is not there. From `expo/functions`:

`firebase deploy --only functions:searchFoodDatabase,functions:getFoodFromDatabase,functions:lookupFoodBarcode --project zown-3c512`

Then from `expo/`, `eas update --branch main --environment production --message "Food search and barcodes, own the day"`, and close and open the app twice.

**Checking it on the phone**

- [ ] Search "banana": the first food is "Bananas (raw)" at 89 kcal per 100 g, with stars, not a "Banana" at 105.
- [ ] Search "chicken breast": "Chicken Breast (raw, meat & skin)" is first. Search "peanut butter": a peanut butter is first, not cookies or fudge.
- [ ] Search "nutella": the product with "Nutella" as its brand, under its name, not in the name.
- [ ] Tap a food: its page opens with calories, protein, carbs, fat, a rating, and sodium and saturated fat. A figure YMove did not send is marked as estimated from USDA, or left out; it is never shown as 0.
- [ ] Search for letters that are no food ("zzzzqq"): an empty list, not an error. Turn data off and search: "could not be reached".
- [ ] Scan Nutella (3017620422003) and a Coca-Cola can (5449000000996): the product, brand and per 100 g numbers, with a rating.
- [ ] Scan the barcode 041631000564, or any code on a product YMove does not know: "Product Not Found" and "Manual Entry" goes to search.
- [ ] Scan a QR code: "Product Not Found" at once.
- [ ] Run `firebase functions:log --only searchFoodDatabase --project zown-3c512` after a day of use: a line "food search failed { status: 429 }" says YMove refused a search even after the second try.

**Things this does not do**

- **It has not been run on a phone.** It was tested against copies of what YMove sent in the food check, and with the real functions file run against a fake YMove.
- **YMove publishes no rate limit.** The food check was refused 2 times in 42 requests, with a plain nginx page, no Retry-After and no headers. All the people using the app share one key. If refusals show up in the log, the next step is to remember answers for a while on the server, or to ask USDA when YMove refuses.
- **Foods saved before this change** (recents, favourites, logged foods that were opened by id) carry Calorie API ids, which YMove does not know. They are not found when opened again; searching for them again works.
- **Search is YMove's.** For some words it is poor ("white rice cooked" finds cod and corn first). The order above helps with common foods and does not fix that.
- **Recipes, the recipe link import and the ingredient search** are untouched and still use Spoonacular.
- **Going back.** `git revert` the commit and `eas update` again: the app asks the Calorie API functions again, which are still deployed. The new functions can stay.

## Rep pacing and rest on the workout screen (15 December 2026)

What it is: the timer in the video box of the workout screen paces one rep at a time, and a rest follows each set. This replaces the whole-set timer described under "The video box" earlier in this file (a set of 10 reps showed 0:30 and counted down once).

The next section, "The workout screen runs itself", changes how the rest begins and ends (it now begins by itself when a set ends, on the set that was just done). Where the two differ, follow the next section.

**What it does**

- **A set of reps shows "Rep 4 of 12" and the seconds left for that rep.** Each rep is 3 seconds (a controlled pace). The bar under it fills as the whole set goes by. At the end it says "Set done" and stops, as it did.
- **A rest follows a set that was rated, or one that ran out and was moved on from with the middle button.** The next exercise is already on screen, the box says "Rest" with a countdown, and the next set starts by itself when the countdown ends. Skipping ahead, going back, or jumping to a set takes no rest, and there is none after a timed exercise or after the last set.
- **How long the rest is.** The rest time the plan or the Coach gave that exercise (`restSeconds`, 0 to 10 minutes; 0 is no rest). When there is none, it goes by the reps of the set that was just done: 5 or fewer, 3 minutes (strength); 6 to 12, 75 seconds (muscle size); more than 12, 45 seconds (endurance). These sit inside the ranges the guides give for resting between sets: 3 to 5 minutes for strength, 60 to 90 seconds for muscle size, 30 to 60 seconds for muscular endurance (Colorado State University, "Rest intervals and resistance training"; ACE-supported research on 1 and 3 minute rests).
- **The middle button** skips what is left of the rest (VoiceOver says "Skip rest"). "Pause Workout" in the menu stops the rest, and the middle button then starts it again.
- **A timed exercise** (a plank) keeps showing its time, with no rep count.
- **The next set's reps** are the ones it is aimed at: a Hard set lowers them, and the rep count and the set's time follow.

**Checking it on the phone**

- [ ] Start a workout. The box says "Rep 1 of 10" (or the reps of the exercise) with 0:03, and the seconds count 3, 2, 1, then "Rep 2 of 10".
- [ ] Let a set run to the end: "Set done" and 0:00. Tap the middle button (it says next): the next exercise comes up with "Rest" and a countdown.
- [ ] Rate a set (Easy, OK or Hard) before it runs out: the same, "Rest" with a countdown, and the weight and reps boxes of the next set are ready to fill while you rest.
- [ ] Let a rest run out: the set starts by itself at "Rep 1 of N".
- [ ] During a rest, tap the middle button: the rest ends and the set starts. Open the menu, tap Pause Workout: the rest stops; tap the middle button: it goes on.
- [ ] Tap the forward arrow instead of rating: no rest, the next set starts at once. Same for the back arrow.
- [ ] A heavy set of 5 or fewer reps rests 3:00; a set of 8, 1:15; a set of 15, 0:45.
- [ ] The label ("Rep 4 of 12" or "Rest") is readable over a bright video and over a dark one.

**Things this does not do**

- **The video is not retimed to the 3-second rep.** The clip plays at its own speed and loops; the rep count and the seconds are what pace you. YMove does not say how long a rep takes in its clips, so the clip cannot be fitted to the pace. If the clips turn out to show a rep much slower than 3 seconds, the clip can be sped up to match, which is a separate change.
- **It has not been run on a phone.** It was played in tests on the real screen with the clock moved forward, the middle button and the menu pressed.
- **The pace is fixed at 3 seconds a rep** for every exercise. A tempo per exercise (a slow squat, a quick jump) is not set anywhere yet.
- **No sound or buzz** when a rest ends or a rep begins.

## The workout screen runs itself: set, rest, next set (15 December 2026)

What it is: the workout screen now flows the way a coach-led timer does. A set ends, the rest begins, the next set starts, without a tap. The layout is the one it had; the voice, the buzz, the rest buttons and the video behave differently.

**What it does**

- **A set that runs out goes into its rest by itself.** The voice counts the last 5 seconds (5, 4, 3, 2, 1), says "Set done", and the phone buzzes. The box says "Set done" for 2 seconds, then "Rest" with the countdown, on the same set. There is none after the last set of the workout: it stays on "Set done" with the green check.
- **Rating a set before it runs out ends it there** and starts the rest, with the rest worked out from the reps you logged.
- **The set stays on screen while you rest.** Its Easy / OK / Hard buttons (or its logged numbers) are still there. Rating it during the rest logs it and leaves the rest running. When the rest ends the next set comes up, and the one before can no longer be rated.
- **The rest ends by itself and the next set starts**, with a light buzz. The middle button says "Skip rest" and does it now. While you rest the back and forward buttons say "Rest 10 seconds shorter" and "Rest 10 seconds longer"; a rest made shorter than what is left ends; the longest rest is 10 minutes. The time already rested is kept (the bar does not jump). "Pause Workout" stops the rest; the middle button then says "Resume rest".
- **The video holds still** while the workout is paused and during the rest, and plays again when the next set starts. The next exercise's video is looked up while you are on the one before it, so it is there when its set starts.
- **The count agrees with the reps box.** A range such as "8-10" is paced as 8 (the number the reps box starts with); when the Coach's or the load rules' target for the set arrives a moment after it began, the count moves to it from where the set is.
- **A set whose reps are written as a time** ("30 sec", "1 min") is a hold: the timer counts that time down with no rep count, and rests 45 seconds (or the exercise's own rest). A timed exercise with no sets rests the same way.
- **Workout Progress counts the sets that were done** (run out on their timer, or rated). A set skipped with the forward arrow is not counted. A set that ran out and was not rated counts as done, and is not reported to the training engine as skipped. The saved workout still treats a set gone past as before.
- **Voice Cues** in the menu (the three dots) turn the voice on or off; the choice is kept. The buzz stays on.

**Checking it on the phone**

- [ ] Start a workout and let the first set run. In the last 5 seconds you hear 5, 4, 3, 2, 1, then "Set done" and feel a buzz. The box says "Set done", then after 2 seconds "Rest" with a countdown. You tapped nothing.
- [ ] During the rest the set you just did is still on screen. Tap Easy, OK or Hard: it logs, and the countdown keeps going.
- [ ] Let the rest run out: the next exercise comes up at "Rep 1 of N", with a light buzz.
- [ ] Tap the middle button during a rest: it ends the rest and starts the set. Tap back and forward during a rest: 10 seconds off and 10 seconds on.
- [ ] Rate a set before it runs out: the rest starts at once.
- [ ] Pause the workout from the menu during a set and during a rest: the video stops with it, and the voice stops. Start again: it goes on, and a number already said is not said twice.
- [ ] The last set of the workout: "Set done" and the green check, with no rest.
- [ ] In the menu, tap Voice Cues: Off: no more voice. Close the app and open it: it is still off. Turn it on.
- [ ] Play music (Spotify or Apple Music) and run a set: the voice can be heard over it, and the music comes back at its volume afterwards. This is the one to watch for.
- [ ] A plank written "3 x 30 sec": it counts 0:30 down with no "Rep", then rests 0:45.
- [ ] Skip two sets with the forward arrow: Workout Progress does not move.
- [ ] Open a workout whose exercises have a range, such as 8-10: the reps box and "Rep 1 of 8" agree.

**Things this does not do**

- **It has not been run on a phone.** It was played in tests on the real screen with the clock moved forward and the buttons pressed; the voice and the buzz were stood in for, so whether they are heard and felt, and how they sit with music, are for the phone.
- **The next video was only looked up ahead, not loaded.** It is loaded ahead now: see "The workout screen, checked against a coach-led timer" below.
- **The layout is as it was.** The floating buttons still cover the first cards under Next Moves, and the box moves when "Check my form" appears.
- **The clip is not retimed** to the 3-second rep (same as before).
- **While you rest, the back button is "10 seconds shorter", not "previous exercise".** Skip the rest first to go back.
- **Looking one exercise ahead** makes YMove count that exercise a few minutes earlier than before, and also when you stop before reaching it.

## Plans: monthly AI messages, packs for every plan, member-price packs for Legend (15 December 2026)

The AI messages follow the subscription plan from the setup document. **This is a change for people on Free:** Free now includes no AI messages, and a Free person talks to the Coach only while they have pack messages (or Premium Pass bonus messages) left. Before, Free had 3 Coach messages a day.

**What it does**

- **The messages a person sends are one monthly allowance:** Free 0, Pro 300, Legend 750. The Coach, the help chat, the meal photo scan and recipe import are counted together. The month is the calendar month in New York, so it starts over at midnight Eastern on the 1st. The numbers are in one place, `AI_MONTHLY_LIMITS` in `lib/entitlements.js` (and its exact copy `functions/src/entitlements.js`).
- **Allowance first, then packs.** When the month's messages are used up (on Free, from the first message), a pack message pays for one, one at a time. Pack messages never expire. They are the same bonus messages the Premium Pass gives (`aiMessages` in `users/{uid}/data/premiumRewards`).
- **The comments the app asks for by itself keep a daily allowance** (the Health comment, the Today brief, the Coach's notes: 3 a day on Free, 8 on Pro, 15 on Legend), apart from the messages a person sends, and are open to every plan. Pack messages never pay for them, so the app cannot use up what someone bought.
- **The Plans screen.** Free reads "No AI messages included: add a message pack when you want them", Pro "300 AI messages a month", Legend "750 AI messages a month" and "Message packs at a member price". Free sees an intro that says Free includes no messages; Legend sees the packs as their own member-price products (`messages_25_member`, `messages_100_member`, `messages_250_member`); Free and Pro see the standard ones.
- **When a person runs out** the Coach's reply says so in words for the plan: Free "You have no AI messages left. Add a message pack, or upgrade to Pro for 300 a month."; Pro "You have used all 300 of this month's AI messages. Upgrade to Legend for 750 a month, add a message pack, or they come back on the 1st."; Legend the same without the upgrade. Each has **Get more messages**.

**Putting it live: the app update, then the function**

1. `eas update` for the app (the screen and the wording).
2. `firebase deploy --only functions:postLLM --project zown-3c512` from `expo/functions`. `postLLM` is the one function that counts messages, so until it is deployed the server still gives Free its 3 a day and the old daily limits, while the app already says otherwise. Deploy both close together.

**Checking it**

- [ ] Free, no pack messages: send the Coach a message. It says you have no AI messages left, with **See plans** and **Get more messages**. In the console no `aiUsage` document for this month is made.
- [ ] Console: `users/<uid>/data/premiumRewards`, set `aiMessages` (number) to 2 on the Free account. Send two messages: both are answered, and `aiMessages` goes to 1, then 0. The third is refused.
- [ ] Console: `entitlements/<uid>` set to tier `pro`. Send a message: it is answered and `aiUsage/<uid>_<month>` holds `messages: 1`. Set `messages` to 300: the next message is refused with "You have used all 300 of this month's AI messages". Set `aiMessages` to 3 on the rewards document: the next message is answered, `messages` stays 300 and `aiMessages` drops by one.
- [ ] A meal photo scan (Pro) and a Coach message both raise the same `messages` count.
- [ ] A Pro account at 300 with pack messages left opens Health: the comment still comes (up to 8 a day) and `aiMessages` does not drop.
- [ ] Plans screen, Free: the Free card says no AI messages are included; "More messages" says Free does not include AI messages and Pro gives a monthly allowance. Pro: "300 AI messages a month". Legend: "750 AI messages a month" and "Message packs at a member price", and the three packs are the member ones. (Buttons still say "Coming soon": nothing can be bought.)

**Things this does not do**

- **Nothing can be bought yet.** Packs and plans are still "Coming soon". To open the packs, make the six products in App Store Connect and RevenueCat (the three standard ones and the three `_member` ones), and add the server step that credits a purchase (see "Message packs").
- **The month is the calendar month, not the day a person subscribed.** It starts over for everybody at midnight Eastern on the 1st.
- **The rest of the setup document is not built:** gear member pricing and early access, the Fit Box, and the Battle Pass tracks by plan do not exist in the app, so none is listed on the Plans screen. The Premium Pass is still its own document and is not part of Pro or Legend. Body scan moved to Pro and Legend on 15 December 2026 (see "Body scan on Pro and Legend"); try-on is as it was.
- **The member price is set in the store**, not in the app: the app only picks which products to show.
- **Going back.** `git revert` the commit, `eas update`, and deploy `postLLM` again. The monthly `aiUsage` documents left behind do no harm.

## The workout screen, checked against a coach-led timer (15 December 2026)

What it is: a second pass over the workout screen, from a recording of it next to a recording of a coach-led timer. Nothing is moved; four things behave differently. This is an update (`eas update`); no function changes.

**What it does**

- **The voice is heard with the phone's silent switch on.** The recording of the screen had no sound at all: an iPhone says nothing out loud when its silent switch is on unless the app has asked for sound in silent mode, and the app had not. It asks once, when the screen opens, as playback that mixes with the music (the music is not stopped or turned down). The counting (5, 4, 3, 2, 1) and "Set done" are said with the switch on or off. The buzz was never affected.
- **The box no longer opens on black.** The video of the exercise that comes next is loaded behind the one on screen (hidden, held on its first frame) as soon as it is known. When its set starts it is the one that plays, already loaded. Only the exercise after the one on screen is held, and only when it has a video and is another exercise (a second set of the same exercise has its video already).
- **The rest is a big number over the video.** While you rest the box shows the seconds left as one large number, with "Up next: Knee Push-Up" under it (for another set of the same exercise, "Up next: Bodyweight Squat, set 2"). For the first 2 seconds after a set it shows a white check in place of the number. The movement that was playing is held under it, dimmed. "Rest" and the bar and the small clock are still there, above it. Nothing under it stops working: the full-screen button, Easy / OK / Hard and the floating buttons all take a tap as before.
- **The seconds over the video can be read.** The small clock was white text straight on the clip, and on the light backgrounds of the YMove clips (the plank, the squat) it could not be seen. It is white on a dark pill now, with digits of one width so it does not shift as it counts.

**Checking it on the phone**

- [ ] Put the silent switch on (the switch on the side of the phone, orange showing). Run a set: you hear 5, 4, 3, 2, 1 and "Set done". Put it off and run another: the same.
- [ ] Play music (Spotify or Apple Music) and run a set: the music keeps playing at its own volume, and the voice can be heard with it. If the voice is hard to hear over loud music, tell me: turning the music down while it speaks is possible, but it also turns it down for as long as the video plays, so it was not done.
- [ ] The first exercise of a workout opens on its video. Let a set end and the rest run out (or skip it with the middle button): the next exercise's box shows its video moving at once, with no black box and no spinner, at least on a good connection.
- [ ] Skip ahead with the forward arrow two or three times quickly: each next exercise may take a moment, but the one after a rest does not.
- [ ] A rest: a big white number counts down over the dimmed clip, with "Up next" under it. The first 2 seconds are a check. Tap "Skip rest" (the middle button) and the next set starts. Tap the full-screen button during a rest: it still opens.
- [ ] The small clock at the bottom right of the box can be read on the plank and on the squat.

**Things this does not do**

- **It has not been run on a phone.** The tests play the real screen with the clock moved forward, a stand-in for the video and a stand-in for the voice. Whether the voice is heard in silent mode, and how it sits with music, are for the phone. The sound setting is the one the app's feed videos already use (`components/PostMedia.jsx`), with the music left playing.
- **The voice does not turn the music down.** The app's sound mode stays on for as long as the video plays, so turning the music down while the voice speaks would turn it down for the whole set. The voice is mixed over the music instead.
- **The running screens and the stretch player speak with the same setting still off** (`app/running/active.jsx`, `components/StretchPlayer.jsx`, hiking and off-route voices): with the silent switch on they say nothing, as the workout screen did. They were left as they are, since this pass was the workout screen.
- **One video is held ready, not all of them.** A slow connection can still show black for a moment on the first exercise, or after a long rest if the phone dropped the held video.
- **A video that the phone cannot play** still gives way to its picture, or to nothing, as before.

## Exercise pictures from YMove in the grey boxes (15 December 2026)

What it is: the grey boxes with an icon (the tiles on the Workouts tab, the exercise rows and the top of a workout's page, the Next Moves cards on the workout screen) show a picture of the exercise from YMove. Nothing is moved: the box is the same size, and a box with no picture is the grey box it was. This needs a function deployed and then an update, in that order.

**Deploying it (once)**

From `expo/functions`, then from `expo/`:

```
firebase deploy --only functions:getYmoveThumbnails --project zown-3c512
eas update --branch main --environment production --message "Exercise pictures, own the day"
```

The function uses the YMove secret that is already set (`YMOVE_API_KEY`). An app that is updated before the function is deployed shows grey boxes (the picture lookup is told "not found", says so once in the log, and tries again next time); nothing breaks.

**What it does**

- **The function** `getYmoveThumbnails` takes up to 10 exercise names and gives back, for each, the addresses of its picture (square, wide, tall) or "none". It asks YMove's list of exercises with videos left out, so it does not count against the 100 exercises of the trial, and it matches names the same strict way the videos do (`pickExercise`). A name YMove could not be asked about (busy, or out of reach) is left out of the answer, so the app does not remember "none" for it.
- **The picture addresses are kept on the phone**: 30 days for a picture, 3 days for "none" (so an exercise YMove adds later is found), at most 500 names. YMove says these addresses carry no token and are meant to be kept. Video addresses are not kept (they expire after 48 hours). Logging out removes them with the other saved keys.
- **Workouts tab.** A tile shows the first of its first three exercises (the program: four) that has a picture and that no tile before it on the screen shows. If every exercise of a tile is taken or has no picture, a picture already shown is used again before a grey box is. The community workouts are always worked out as a whole, so choosing a category does not change a tile's picture. My Workouts: its first 20 workouts.
- **A workout's page.** Each exercise row shows its own picture in the square box. The top of the page shows the first exercise's picture that there is one for, with the name and the stats over it as over the grey box.
- **The workout screen.** The Next Moves cards show the exercise's picture with the play button over it.
- **On the first open it asks for the names in the order they matter**: the first exercise of every tile, then the second, and so on, 10 names at a time, one call after the other. The first tiles fill in while the rest are still coming. After that it is read from the phone.

**Checking it on the phone**

- [ ] Open the Workouts tab after the update (close and open the app twice first). Within a few seconds the Community Workouts tiles start to fill with pictures, the first ones first. Pull to refresh does not clear them.
- [ ] Scroll the Community row, and the Stretch & Mobility row: most community tiles have a picture; the Stretch tiles may have few or none (see below).
- [ ] Choose a category chip (Core, HIIT…): the tiles that stay keep the pictures they had.
- [ ] Open a workout: each row has its picture, and the top shows one. Rows with none have the grey box and the body icon.
- [ ] Start a workout: the Next Moves cards show pictures, with the play button on them.
- [ ] Close the app, put the phone in airplane mode and open the Workouts tab: the pictures kept from before are there (the images themselves are drawn from the phone's own image cache, which can be empty after a long time).
- [ ] Log out and in as someone else: nothing from the first account is kept (the pictures are not personal, but they are cleared with everything else).

**Things this does not do**

- **It has not been run against YMove or on a phone.** The tests stand in for the function, the phone's storage and the pictures. The function is tested against YMove's answers as the docs describe them, not against the live service.
- **Some boxes will stay grey.** The names are matched strictly, and in the last check about 6 in 10 of the app's exercise names matched. A tile is only grey if none of its first three exercises matched; a row is grey if its exercise did not. The stretches (calf stretch at a wall, child's pose…) are the likeliest to find nothing. Tell me which names stay grey and they can be added to the name matching (`functions/src/ymoveExercise.js`), which also gives their videos.
- **A picture can repeat.** The top of a workout's page shows the first exercise's picture, and the first row shows the same exercise (a different cut of it). A tile that has only one picture to choose from shows it even when another tile has it.
- **The first open asks YMove a lot.** About 70 names for the community workouts, and more for the stretches and the saved workouts, 10 per call. These are list requests and they do not count against the trial's exercise cap, but they do go to YMove and it can answer "too many requests": the function waits and tries once more, and a name it could not ask about is asked again the next time the screen opens. There is no limit per person on the function; a person who opens the Workouts tab repeatedly with nothing kept can ask the same names again.
- **The pictures are YMove's, as the videos are.** When the plan with YMove ends, they end with it (the kept addresses stop loading and the boxes go back to grey; after 30 days nothing is kept).
- **Going back.** `git revert` the commit and `eas update`; the function can stay deployed, unused.

## Body scan on Pro and Legend (15 December 2026)

What it is: the body scan, its AI insight, the 3D body and comparing scans are part of Pro as well as Legend. Free still has none (a free scan from the Premium Pass still opens the camera and the insight once). It is a rule change in `lib/entitlements.js` and its copy in `functions/src/entitlements.js`, so it needs the function deployed and then an update.

**Deploying it (once)**

From `expo/functions`, then from `expo/`:

```
firebase deploy --only functions:generateBodyCompositionInsight --project zown-3c512
eas update --branch main --environment production --message "Body scan on Pro, own the day"
```

An app that is updated before the function is deployed shows the scan to a Pro person, and the insight then answers "Body scan and 3D body needs Legend" until the function is deployed.

**What it does**

- **Plans screen.** "Body scan and 3D body" is listed under Pro, and Legend lists "Everything in Pro" (the lists are built from the rules, so they move together).
- **Health, Body Composition.** On Free the card says "Pro" and "Body scan is part of Pro". On Pro and Legend there is no label.
- **Locked screens** (the scan camera and Compare Scans) say "part of Pro" to a Free person, and open for Pro and Legend.
- **Not changed:** Premium Pass (it is not part of Pro or Legend), the AI message allowances, try-on, and anything on Free.

**Checking it on the phone**

- [ ] Free: Health, Body Composition says "Pro" and "Body scan is part of Pro", with "See plans". Plans shows "Body scan and 3D body" under Pro, and not under Legend.
- [ ] Set `tier` to `pro` in `entitlements/<uid>`: within seconds the Body Composition label goes, "Scan now" opens the camera, and a scan gets its AI insight.
- [ ] On Pro: Progress or Health, open Compare Scans (needs two scans): it opens.
- [ ] On Pro: open a scan's 3D body. It builds as before.
- [ ] Set `tier` back to `free`: the label comes back, and a scan you took on Pro still opens from the list.

**Things this does not do**

- **It has not been run on a phone.** The tests check the rules, the Plans screen, the Health card, both locked screens and the function with the plan stood in.
- **Cost.** Each scan's insight is one small `gpt-4o-mini` call. It is not counted against the plan's AI messages, as before, and there is no limit per person on how often a Pro person can ask for one. The 3D body is built by the separate mesh service, which checks that the person is signed in and not their plan; the plan is checked on the phone.
- **Going back.** `git revert` the commit, deploy the function and `eas update`.

## Zown Coins: earned on the Battle Pass, spent on AI messages (15 December 2026)

What it is: a coin balance a person earns by claiming Battle Pass tiers and swaps for AI messages on the Plans screen. One coin is worth $1 of messages at the standard pack price. Nothing else earns coins and nothing else spends them. The amounts and prices are in one file, `lib/zownCoins.js` (the copy in `functions/src/zownCoins.js` has to match it: `__tests__/zownCoinsParity.test.js`).

- **Earned:** every fifth free-track tier pays one coin, tiers 25, 50 and 75 pay two, tier 100 pays five: 27 coins on the whole pass. The server pays them in the same step as the claim (`claimBattlePassTier`), once per tier, and only once the level in the XP ledger has reached the tier. A finished workout earns nothing.
- **Spent:** `messages_25` costs 3 coins, `messages_100` costs 10 and `messages_250` costs 20. The pack's messages go on `aiMessages` in `users/{uid}/data/premiumRewards`, the same place a store pack and the Premium Pass put theirs, so they are used only after the plan's messages for the month run out, and they never expire.
- **Kept:** in the same `premiumRewards` document (`coins`), which only the functions write, so the balance cannot be edited from the phone.

**Deploying it (once)**

From `expo/functions`, then from `expo/`:

```
firebase deploy --only functions:claimBattlePassTier,functions:redeemCoins --project zown-3c512
eas update --branch main --environment production --message "Zown Coins, own the day"
```

An app updated before the functions are deployed shows the coin tags and the Zown Coins section, but a claim pays no coins and a swap says it could not be made, until `claimBattlePassTier` and `redeemCoins` are deployed. No rules change is needed: `premiumRewards` is already server-write-only.

**What it does**

- **Battle Pass.** Tiers that pay coins show "+1 coin" (or "+2 coins", "+5 coins") under their name. Claiming one says how many were added and where to spend them.
- **Plans screen.** Under "More messages", a "Zown Coins" section shows "You have N Zown Coins" and the three packs with "Use 3 coins", "Use 10 coins", "Use 20 coins". A pack the person cannot afford is switched off. The swap works while the store packs still say "Coming soon", because it needs no store purchase.
- **My Rewards.** The "left" box lists the coins with the bonus messages and free scans.
- **Not changed:** the Premium Pass, the monthly allowances, the store packs, gear and the Fit Box (those stay in dollars on the web store).

**Checking it on the phone** (use a test account)

- [ ] Battle Pass: tier 5 shows "+1 coin" and tier 25 (scroll to it) "+2 coins". Tiers without coins show nothing.
- [ ] With the level at 5 or more (the XP ledger `users/<uid>/stats/xp`, `total` of 4184 is level 5; in the console is fine on a test account), claim tier 5: an alert says "+1 Zown Coin added". `users/<uid>/data/premiumRewards` now has `coins: 1`. Tap the same tier again: nothing is added.
- [ ] Claim tiers up to 15 (`total` of 17086 is level 15): the balance is 3. Plans, "Zown Coins": "You have 3 Zown Coins", "Use 3 coins" on the 25-message pack is on, the other two are off.
- [ ] Tap "Use 3 coins": an alert says 25 bonus AI messages were added for 3 Zown Coins; the balance goes to 0 and "25 bonus AI messages left" shows under "More messages". The document now has `coins: 0` and `aiMessages: 25`.
- [ ] On Free with those 25 messages, ask the Coach a question: it answers, and `aiMessages` drops to 24 (Free has no monthly messages, so a bonus message is used from the first one).
- [ ] Airplane mode, tap "Use ... coins" with enough coins: "Could not swap", nothing taken.
- [ ] Sign out and in as another account: its balance is its own.

**Things this does not do**

- **It has not been run on a phone or against the deployed functions.** The tests check the coin rules, the server payout and swap (against a stand-in for Firestore), the store and the three screens. Firestore's own handling of two swaps arriving at the same instant is not tested here: the swap runs in a transaction, which Firestore retries on a clash.
- **Coins cannot be bought and cannot be cashed out.** A person who wants messages for money buys a pack. If you want buyable coins later, that is a store purchase of its own.
- **The coin amounts and pack costs are my defaults, not yours.** If the store prices of the packs are not $3, $10 and $20, a coin is not worth exactly a dollar until you change the costs in `COIN_PACKS` (both copies).
- **Coins earned before this update are not backfilled.** Only tiers claimed after the functions are deployed pay coins; a tier claimed earlier stays claimed and pays nothing.
- **Going back.** `git revert` the commit, deploy `claimBattlePassTier`, `eas update`. Coins already paid stay on the document and do no harm; `redeemCoins` can be left deployed.

## Video box: the whole clip, centered (15 December 2026)

What it is: the demonstration clip in the video box of the workout screen is shown whole and centered, as it was before the box was made to fill, so a tall or square clip is no longer cropped (the head cut off in a Burpee or Jump Squat). The space beside the clip is no longer dark: it carries on the clip's own studio, so the clip seems to fill the box (the way it does this is described in "Video box: the studio carried on beside the clip", below). The full-screen view is unchanged (it already showed the whole clip).

- **Where:** `app/workout/active.jsx` (`fit="contain"` for the clip on screen and the one held ready behind it), `components/DemoBackdrop.jsx`, and the grey in `lib/demoBackdrop.js`. The picture is the one the app already gets with the clip from `getYmoveExercise` (`imageUrl`), so **no function change and no deploy is needed.**
- **Also changed, so they still show on the light studio:** the full-screen button is a dark translucent circle (it was white at 20%, which vanished on white), the progress bar has a dark track under its white fill, and the loading spinner is dark grey. The dark pills for the rep and the clock are as before.

**Publishing it**

From `expo/`:

```
eas update --branch main --environment production --message "Whole clip in the video box, own the day"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Start a workout with Burpee or Jump Squat. The model is whole, head to feet, centered in the box. Nothing is cut off at the top or bottom.
- [ ] Beside the clip there is no dark bar and no hard edge: the studio around the model carries on to the sides of the box. A faint change of tone where the clip ends is expected on some clips (see below); a dark or black bar is not.
- [ ] The Plank clip (white studio) has a white or near-white backdrop at the sides, not grey.
- [ ] Between exercises (the next clip held ready), the box never flashes black: the grey or the picture is there before the clip starts.
- [ ] Rest: the big number and "Up next" still lie over the dimmed clip and its backdrop; the dim covers the whole box, sides included.
- [ ] The full-screen button, the progress bar and the clock are readable on a white clip, including where they lie over the sides.
- [ ] Turn off the connection after the workout opens, then go to an exercise whose clip was not loaded yet: a plain grey box with the picture or the icon, not a black one.
- [ ] Full screen still shows the whole clip, larger, on black.

**Things this does not do**

- **It has not been looked at on a phone.** I measured your recording (the clips' studio is near white at the top and a little darker toward the bottom, and a little pink in the grey, with the white clip pure white) and the tests check the fit, the backdrop and the buttons. How well the blurred picture matches the sides of each clip is exactly what the phone check above is for.
- **How the sides are made changed afterwards**, to carry on from the clip's own edge (below).
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Video box: the studio carried on beside the clip (16 December 2026)

What it is: the clip in the video box stays whole and centered, not zoomed and not cropped, and the space beside it now carries on the clip's own studio the way a background is extended in a photo editor. The thin strip of the clip's picture along its edge is stretched out to the edge of the box, so the colour and the shading of the studio run straight on from the clip, with no join. This replaces the blurred copy of the whole picture that was drawn there before, which looked like a separate block beside the clip. A clip that is wider than the box gets the same above and below.

- **Where:** `lib/demoBackdrop.js` (where the clip sits, and the pieces that are stretched), `components/DemoBackdrop.jsx` (draws them), `components/ExerciseDemo.jsx` (tells the box how big the clip is once it is ready), `app/workout/active.jsx` (keeps the size of each exercise's clip, also for the clip held ready behind). It uses the picture the app already gets with the clip (`imageUrl`), so **no function change and no deploy is needed.**
- **What is not changed:** the clip, its fit (`contain`), the full-screen view, the buttons over the box, and the grey that shows until the clip is ready or when an exercise has no picture.

**Publishing it**

From `expo/`:

```
eas update --branch main --environment production --message "Extend the clip's studio beside the clip"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Start a workout with Burpee or Jump Squat. The model is whole, head to feet, exactly as big as before: nothing is zoomed in.
- [ ] Beside the clip there is no dark bar and no zoom. How well the sides match the clip's own studio depends on the picture YMove sends with the clip; see "Things this does not do" below.
- [ ] Open a clip where the person or the mat touches the left or the right edge of the clip. A dark band that runs out sideways from it is expected there (the mat or the leg carried on); tell me which exercise if it looks wrong.
- [ ] Go to the next exercise and back: the sides are there at once, not grey for a moment first (a brief grey while a clip loads is fine).
- [ ] A clip that is wider than the box has the studio above and below it, not at the sides.
- [ ] The full-screen button, the progress bar and the clock are readable over the sides.
- [ ] With the YMove Pro plan on, there is no "TRIAL" mark on the clips, so none smears out sideways.

**Things this does not do**

- **It has not been looked at on a phone.** I tested the idea on frames from your recordings (the sides carried on cleanly where the studio was clean, with a faint smear where a "TRIAL" letter touched the edge, which the Pro plan removes), and the tests check the maths of where each piece goes. How it looks on each real clip is the phone check above.
- **The sides are made from the picture YMove sends with the clip, and on your recording that picture is brighter than the video** (a near-white studio against the video's pinkish grey), so there is a change of tone where the clip ends. The sides carry on the picture's studio, not the video's. Matching the video exactly needs a frame taken from the video itself, which needs a native module, so a new build and not an update; it is worth adding to the next build.
- **The blur is a setting I chose** (`DEMO_EDGE_BLUR`, 8). iPhone and Android do not blur by exactly the same amount, so one may look a touch softer than the other.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Exercise pictures: the whole picture, with its studio carried on beside it (16 December 2026)

What it is: an exercise's picture in a card, tile or row (the Next Moves cards on the workout screen, the tiles in My Workouts, Training Program, Community Workouts and Stretch & Mobility, the exercise rows and the big picture at the top of a workout's page) used to be zoomed in to fill its box, so a tall picture lost the head and the feet. It now shows whole, fitted and centered, and the picture's own studio is carried on out to the edge of the box, the same way as beside the clip in the video box, so there is no grey bar. The extension is made from the same picture, so it joins it exactly.

- **Where:** `components/ThumbImage.jsx` (the one component every exercise picture goes through), `components/EdgePieces.jsx` (draws the pieces, shared with the video box), and the small blur in `lib/demoBackdrop.js`. It uses the same picture the app already loads, so **no function change and no deploy is needed.**
- **What is not changed:** which picture is chosen, the grey box and its icon when there is no picture or it cannot load, the play button over the Next Moves cards, and the sizes of the boxes.

**Publishing it**

From `expo/`:

```
eas update --branch main --environment production --message "Whole exercise pictures with the studio carried on"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a workout. In Next Moves, a tall picture (Bodyweight Squat) shows the whole person, head to feet, with the studio carried on to the sides of the card: no grey bar, no hard line where the picture ends.
- [ ] A wide picture (Plank, Knee Push-Up) shows whole too, with the studio carried on above and below it.
- [ ] The play button is still on the picture, and the name and the set are still under the card.
- [ ] In My Workouts and the other rows of tiles, and in a workout's exercise list, the pictures show whole the same way. An exercise with no picture still shows its grey box and icon.
- [ ] The big picture at the top of a workout's page shows whole, with the studio carried on around it.
- [ ] A picture that cannot load (turn off the connection before opening a screen) shows the grey box and its icon, not a blank.

**Things this does not do**

- **It has not been looked at on a phone.** The tests check where each piece goes and that the whole picture shows; how it looks on each real picture is the check above.
- **The person is smaller in a card than before**, because the whole picture now fits instead of being zoomed in. That is the point, but it is a change you will see.
- **A mat or a limb that touches the edge of a picture is carried on sideways too**, as a dark band running out to the edge of the box. If one looks wrong, tell me which exercise.
- **The big picture at the top of a workout's page changes too**, because it goes through the same component. If you want it left zoomed in, say so and I will make it the one place that is.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Every map in black, white and grey, the same as the run maps (16 December 2026)

What it is: the app draws a map in four places: the live run, a saved run or hike (and the small route on a shared run), the Trail Route on a trail's page, and the live hike. The first two were already the muted dark map with a white route. The Trail Route used a coloured terrain map with a green line and red and green pins, and the live hike used the standard map with a blue dashed line, a green line and a green pin. Now all four share one setting, `MAP_LOOK` in `constants/runMap.js`, so they look the same and a change there changes all of them.

- **Trail Route (a trail's page):** the muted dark map, the chosen path as a white line with a soft glow (like a run's route), the other paths as faint grey-white lines you can tap, a ring where the path starts and a white flag dot where it ends.
- **Live hike:** the muted dark map; the path you picked as a white dashed line, the paths you walked as a white line with a glow on top, the other paths faint, the same ring and flag dot at the ends of the picked path, and you as a white dot with a halo (no green pin).
- **Android:** the same greys as a Google Maps style (`MAP_STYLE`). iPhone ignores it and uses Apple's muted dark map.
- **What is not changed:** the Trail picture (the no-signal drawing that is already black, white and grey), the Map and Trail buttons, the path buttons under the live map, what is tapped or followed, and which path is warned about.
- **A test keeps it that way:** `__tests__/mapLook.test.js` fails if a screen draws a map without `MAP_LOOK`, if a map brings back a coloured pin, or if a colour in the Android style or the route is not a grey.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Black, white and grey maps everywhere"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail and scroll to Trail Route: dark grey map, white route with a glow, a ring at the start and a flag dot at the end. No green line, no red or green pins.
- [ ] Tap one of the faint lines on that map: it becomes the chosen path (white, glowing) and the one that was chosen goes faint.
- [ ] Start a hike on a path and look at the live map: the picked path is a white dashed line, the ring and flag dot are at its two ends, and you are a white dot with a halo.
- [ ] Walk or pretend to walk (or look at the recording after): the path walked is a solid white line with a glow over the dashed one.
- [ ] A saved run, a saved hike and a run in the feed look the same as before: dark map, white route.
- [ ] On an Android phone, if you have one to try: the map is grey, with no green parks and no shop icons.

**Things this does not do**

- **It has not been looked at on a phone.** The tests check which settings each map gets and which colours it draws. How Apple's muted dark map renders on your phone is the check above. Apple decides how grey its muted map is, so a park or water may still show a faint tint there; the run maps are the same, so if they look right to you these will too.
- **The Android style is unchecked on a real Android phone.** It is a standard Google Maps style, but I could not run it here.
- **The Trail picture (no signal) is unchanged.** It is still the dark drawing with no map behind it. It already uses black, white and grey, but it has no labels on its dots and lines; that is a separate change if you want it.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Walking time, daylight and photo light (16 December 2026)

**What it does**

- **Trail page:** a new card under the weather, "Time and daylight". It says how long the chosen path takes to walk, what that was worked out from, and, for today, when you would finish and how long before sunset. It also lists sunrise and sunset with the direction of the sun, the golden hours and the twilight, for photographs.
- **How the time is worked out:** Naismith's rule (5 km an hour, plus 10 minutes for every 100 m climbed), with the usual corrections for going down (gentle slopes a little faster, steep ones slower). When the trail has a height profile it is read stretch by stretch; with only a distance and a total climb it uses those; with only a distance it says the climb is not counted. Rests are not included, and it says so.
- **The daylight line:** "Start now and you finish about 4:05 PM, 30 min before sunset (4:35 PM)", a warning with "Take a light" when less than half an hour is left, "Too late to start now" with the start time that would work, or "This is longer than a day's light" for a very long path. Before sunrise and after sunset it says when the sun comes up. In the polar summer or winter it says the sun does not set or rise, and leaves the photo times out.
- **Whose clock:** the trail's own clock when its time zone is known (the National Weather Service gives it, US only), and it says so; otherwise the phone's clock, and it says that. Sun times are worked out on the phone from the date and the position, so they need no signal. The card updates once a minute.
- **Live hike:** one line under the time hiked, "Sunset 4:35 PM, 1 h 5 min of daylight left" (bold at half an hour or less), "Sunrise at …" before dawn, or "The sun set at …". The voice says "About 59 minutes of daylight left" once at an hour, at half an hour and at a quarter of an hour (a hike that starts late hears one), and "The sun has set. Use your light and take your time." once. It follows the speaker button at the top, so it is silent when that is muted. It uses the phone's clock, which is where the hiker is.
- **Tests:** sun times are checked against an independent astronomy library at eleven places (both hemispheres, the equator, the Arctic circle, mid-winter and mid-summer), to within two and a half minutes; the walking time, the warnings, the card and the live line each have their own tests.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Walking time, daylight and photo light"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail and scroll below the weather: "Time and daylight" with a walking time that looks sensible for the path (about 12 minutes a kilometre on the level, more with climbing).
- [ ] Pick a different path on the same trail: the time changes with it.
- [ ] Compare the sunrise and sunset to your phone's weather app for the same town: they should be within a minute or two.
- [ ] Open a trail in another time zone (a Colorado or California trail): the card says "Times are on the trail's clock" and the times are that place's, not yours.
- [ ] Open a trail outside the US: the card says "Times are on your phone's clock".
- [ ] Late in the afternoon, pick a long path: the line says it is too late to start now, with a start time.
- [ ] Start a hike: a sun line under "Hiking for …". Late in the day, with the sound on, hear the daylight warnings once each.

**Things this does not do**

- **It has not been looked at or heard on a phone.** The tests check the numbers, the wording and when it speaks. Whether the card sits well on your screen, and how the voice sounds, is the check above.
- **The walking time is an estimate, not a promise.** It is a hillwalking rule of thumb. It does not know about rough ground, snow, heavy packs, rests or how fast you are. Fit hikers will often beat it and families with children will not meet it.
- **Sun times ignore hills.** They are for a flat horizon. In a valley or under a ridge the sun will go earlier than the time shown, and the card does not know that.
- **The trail's clock is US only.** Elsewhere it uses the phone's, which is right if you are there and wrong if you are looking at a trail in another country.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Emergency SOS on a hike (16 December 2026)

**What it does**

- **The button:** a small red "SOS" in the top bar of the hike screen, next to the sound button. It also shows on the "Location access is needed" screen, since a call needs no position. Pressing it only opens a panel. It never calls, texts or shares by itself.
- **Where you are:** the panel shows the last GPS reading as plain coordinates to read out to a dispatcher, how accurate it was, and how old it is. After two minutes it says the reading is old and to move to open sky if you can. With no reading yet it says so.
- **Call:** "Call 911" in the US and Canada (and Hawaii, Alaska, Puerto Rico and the US Virgin Islands), "Call 112" everywhere else, from where the phone is. If it does not know where the phone is, it shows both, 911 first. It opens the phone's own call screen and you confirm there.
- **Text my location:** the first time, you type a name (optional) and a phone number for someone to tell. After that one button opens the phone's message screen with their number and the text filled in: where you are hiking (trail and path), the coordinates, how accurate, the time, and a map link. You press send. The contact is kept on this phone only, is not sent to Zown or anyone, and is removed when you log out. Change and Remove are in the panel.
- **Send my location another way:** the same text in the phone's share sheet, to any messaging app.
- **While it is open:** the hike keeps recording. If the phone cannot open a screen, the panel says so and, for the call, says which number to dial by hand.
- **Tests:** the panel never acts before a press, the right link opens for each button (iPhone and Android message links differ), a bad number is refused, the contact is checked on the way in and on the way out, and log out removes it.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Emergency SOS on hikes"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Start a hike: a red SOS in the top bar. Tap it: a panel with your coordinates, "Call 911", and a box for a contact. Nothing has been called.
- [ ] Close it. The hike is still recording (the time keeps counting, the distance still goes up when you move).
- [ ] Add a contact (your own second number is best). Tap "Text my location to ...": the Messages screen opens with their number and the text filled in. Do not send it unless you want to.
- [ ] Tap "Send my location another way": the share sheet opens with the same text.
- [ ] Tap "Call 911" only if you are happy to see the phone's call screen. On iPhone it asks you to confirm before calling. Cancel there. Do not place the call.
- [ ] Log out and back in: the panel asks for a contact again.
- [ ] In Airplane mode: the buttons still open their screens, and the panel says they cannot connect without signal.

**Things this does not do**

- **It has not been tried on a phone.** The tests check what each button opens and says. Whether the screens open as expected on your phone, and how the panel looks, is the check above. Do not test it by calling 911.
- **It cannot make a call or send a text without signal.** It opens the phone's screens; the phone does the rest. A text can sometimes get through where a call cannot. The panel says this.
- **It does not share your position as you move.** The text has the position at the moment you sent it. Sending live location needs an account and a server, which is not here.
- **It does not replace your phone's own emergency features.** Emergency SOS on iPhone, and on some newer phones by satellite, does not need this app. This is a second, quicker way to read out where you are and to tell someone.
- **Which number: 911 or 112.** The outline of where 911 is the number is approximate. At borders and in other countries that also use 911 (Mexico, for example) it offers 112, which most phones route to local emergency services.
- **The contact is typed in, not picked from your contacts.** That would need a new build.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched.

## Finding the real trail paths (16 December 2026)

The trail page and the hike screen draw a trail's paths from OpenStreetMap, asked through a free public server (Overpass). Three things made the paths hard to find: that server was often busy and turned questions away, only the pieces of a trail within 2 km of the trailhead were collected so a long trail was drawn cut short, and the paths offered were the ones nearest the trailhead, not the ones named like the trail.

**What changed**

- **More dependable asking:** two public servers (the one listed on OpenStreetMap's own list of public servers, then overpass-api.de). If the first is slow (5 seconds) or refuses, the second is asked at once, and whichever answers first is used. If both refuse quickly, it waits a moment and asks both again. Each question now carries a 15 second, 16 MiB limit, which busy public servers prefer. Each gives up after 12 seconds.
- **Remembering:** an answer with paths is kept for 15 minutes, as before. An answer with none is kept for 1 minute, not 15, so a search that missed because a server was busy is not repeated for a quarter of an hour. If every server fails, the answer kept from earlier is shown, however old, instead of an error.
- **Nothing near the trailhead:** if no marked path is within 2 km, it looks again within 6 km. The trail page says "Nothing is marked right at the trailhead, so these are the closest marked paths within ...".
- **A trail that runs on:** once the paths near the trailhead are known, a second question asks for every piece with the same names within 10 km, so a long trail is drawn from end to end and its length is the whole trail. Only lines that pass within the search circle are kept, so a trail of the same name somewhere else is not added. If the second question fails, the first answer stands.
- **Paths named like the trail come first:** a path that shares the distinguishing words of the trail's name ("Old Rag Ridge Trail" for "Old Rag Mountain") is listed first. After those, the nearest to the trailhead come first, in steps of 150 m, the longer one first within a step, so a long trail is not listed after a short spur beside the car park.
- **Search again:** when the page finds no paths, there is now a "Search again" button, which asks the servers again and does not use what was kept. "Try again" after an error does the same.
- **One answer for both screens:** the trail page and the hike screen ask the same question (the trail's point and name), so the hike screen reuses the trail page's answer.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Find the real trail paths"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail you know well that used to show no paths, or short ones: the paths appear, the one named like the trail is first, and its length is the whole trail.
- [ ] Open a trail whose trailhead is at a car park a little way from the marked paths: the page says nothing is marked right at the trailhead and shows the closest paths.
- [ ] Open a trail in an area with no marked paths (open farmland, say): it says none were found, and offers "Search again".
- [ ] Switch to Airplane mode and open a trail you opened before: its paths still show (the kept ones). Open one you never opened: it says it could not load, with "Try again".
- [ ] Start a hike on a long trail and walk along the line: no "off trail" warning on the part of the line that used to stop at 2 km.

**Things this does not do**

- **It has not been tried against the real servers.** Those could not be reached from where the code was written, so the questions and the answers were tested against stand-ins that behave like the servers (busy, slow, refusing, empty, partial). How well the real servers answer, and whether the new second question is accepted exactly as written, is the check above. Watch for a trail that is slow to show its paths.
- **Free public servers are not promised.** OpenStreetMap's notes say these servers are for the OpenStreetMap community, that apps should not depend on them, and that they can refuse or slow down at any time. This change makes the app much more patient and gives it a second server, but it cannot make a free service dependable. The lasting fix is a paid Overpass service, or one server of our own behind a function, with the key kept on the server (the key would never be in the app). That is a separate piece of work.
- **Trails kept for offline use before this update keep their old lines** (cut at 2 km, where they were). Open the trail with signal and save it for offline again to replace the line.
- **Only the paths OpenStreetMap has named are found.** A trail nobody has drawn and named on the map is not there to find. That is the data, not the app.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched.

## Satellite picture on the hiking maps (16 December 2026)

The two hiking maps, the route on the trail page and the live map on a hike, can now switch from the grey map to a satellite picture (real imagery with place names). The run maps are not changed.

**What it does**

- **The button:** a small "Satellite" button in the top corner of the map. On the trail page it is top right; on the hike screen it is top left, so it does not sit over the Map / Trail choice. Pressing it switches to the satellite picture, and the button then says "Map" to go back.
- **Grey stays the default.** Nothing changes until the button is pressed.
- **One choice for both maps.** The choice is kept on this phone, so a hike starts on the picture the trail page was showing, and it is still there next time. It is not sent to Zown or anyone, and is removed when you log out.
- **The line is the same:** the route, the start and finish, the walked path and your dot are drawn as before over the picture. The other paths are drawn a little brighter on the satellite picture so they can be seen against trees and ground.
- **Only on a real map.** The button is not shown on the saved picture of a route (the sketch shown when there is no signal), or on the hike screen's Trail picture, since neither is a map.
- **The map does not move.** Switching changes only the picture: the view, the zoom and the line stay where they were.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Satellite view on hiking maps"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail with a route: the map is grey with a "Satellite" button in the top right. Press it: the map becomes the satellite picture with the white route over it, and the button says "Map". Press it: grey again.
- [ ] Pick a trail with several paths: the faint paths are visible on the satellite picture, and tapping one still chooses it.
- [ ] Start a hike: it opens on the picture you left on. The button is top left. Switch, then press Trail and back to Map: the picture is the one you chose.
- [ ] Walk a little: the white line and your dot are clear over the imagery.
- [ ] Close the app and open it again: the picture is the one you left on.
- [ ] Look at a run's map (Running): still grey, no button.
- [ ] In Airplane mode on the hike screen: the screen shows the Trail picture by itself (as before), with no button.

**Things this does not do**

- **It has not been tried on a phone.** The tests check which picture each screen asks the map for and that the button and the line behave. How the imagery looks on your phone, how clear the line is over it, and whether the button sits well on the map, is the check above. If the line is hard to see over some terrain, say where and I will change the line.
- **The satellite picture needs signal.** Imagery is loaded as the map is looked at. Offline, the map under the line stays blank (the line is still drawn), and the hike screen already switches to the Trail picture by itself when there is no signal. The saved copy of a trail for offline use is the line only; it does not include imagery. Saved satellite pictures for offline use are a separate piece of work.
- **It is the map service's picture, not a new service.** On iPhone it is Apple Maps' satellite view, on Android Google's. Nothing was added to the app's keys or settings.
- **No terrain or 3D view yet.** That is a separate piece of work.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched. The kept choice is one small value on the phone and does no harm if it stays.

## Being a better guest on the public map servers (16 December 2026)

The trail paths come from OpenStreetMap's free public map servers. A phone recording on 5G showed "Couldn't load the trail paths" coming back within a second or two, over and over. A weak signal does not do that; servers saying no does. This change makes the app behave the way those servers ask callers to, and puts the real reason on the screen so the cause can be seen instead of guessed.

**What it does**

- **The app says who it is.** Every request now carries an app name and a link to the project, which the public servers ask for. Requests with none can be turned away.
- **No quick retries after "busy" or "refused".** When a server says it is busy (429) it is left alone for a minute. When it refuses the app (403, 406) or does not understand the question (400) it is left alone for five minutes. Callers that keep asking after those answers get banned, and a ban covers everyone on the same phone address. Slow or failed answers (server error, no answer, no connection) are still tried once more on the second server, as before.
- **The community main server is no longer used.** `overpass-api.de` says it is for the OpenStreetMap community, that apps should not use it, and that it bans callers that keep asking. (Which servers are used now is in the section after this one.)
- **The question for the rest of a trail is not repeated if a server rejects it.** The follow-up question that finds the rest of a trail's paths is optional. If a server does not understand it, it is not sent again until the app is closed and opened, and it does not stop the first question from working.
- **A small "Details" line under the error.** Under "Couldn't load the trail paths", in small text, each server's reason in a few words, for example `Details: overpass.private.coffee busy (429); maps.vk.com no connection`. When the servers turned the app away, the main line says "The trail path service is busy. Try again in a minute." instead of "Check your signal". The line is on the trail page and on the hike screen. It holds no personal information, only server names and what they said.
- **Searching again by hand still works** ("Try again" and "Search again"): a server that is being left alone is skipped, and if all of them are, the message comes back at once with the reason, without sending anything.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Be a better guest on the map servers"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail in a park with marked paths, with signal: the paths load, and no "Details" line is shown.
- [ ] Start a hike at that trail: the path picker loads the same way.
- [ ] If "Couldn't load the trail paths" or "The trail path service is busy" still shows, take a screenshot that includes the small "Details" line under it. That line says which server answered what, and is what decides the next step.
- [ ] After a "busy" message, wait a minute and press "Try again": it asks again.
- [ ] If the message was "busy", press "Try again" straight away: it comes back at once with "paused after a refusal" in the details and does not ask the servers again (this is on purpose, so the servers are not hammered). After a minute (five after a refusal) it asks again.

**Things this does not do**

- **It has not been tried against the real servers.** The tests use stand-in servers that answer 429, 403, 406, 400, 503, no answer and no connection, and check what the app does with each. They cannot show what the real servers say to a phone on your network today. The "Details" line exists so the first real failure shows its cause.
- **The recording from 10:57 may have been before the earlier path update was live.** I cannot tell from the recording which version it was running. If this still fails after this update, the screenshot with the details line settles it.
- **Free public servers are not promised.** This makes the app a polite caller; it does not make a free service dependable. The lasting fix is a paid Overpass service, or one server of our own behind a function that keeps a copy of answers for everyone (with any key kept on the server, never in the app). That is a separate piece of work.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched. Which servers are being left alone is kept only while the app is open.

## Which servers the trail paths come from, and what they sent back (16 December 2026)

The "Details" line from the update above, on a phone in New Jersey on 5G, said: `overpass.private.coffee unreadable answer; maps.vk.com no answer in 12 s`. So the app was not being turned away or told "busy". The first server answered with something that was not path data, and the second did not answer at all. This change swaps the second server and shows what the first one sends.

**What it does**

- **VK Maps is replaced by a North America server.** `maps.vk.com` (a guess at an address, not tried from here) gave no answer in 12 seconds. In its place is the North America copy run by dresel.systems (`ovp.dresel.systems/api-na`). Its page on the OpenStreetMap wiki says: free, no key, up to 4 questions at once per address, and "send a User-Agent or Referer that identifies your app", which the app has done since the previous update.
- **It is asked first, only near North America.** That copy holds North America only, and for a place outside it a server like that answers "nothing here", not an error, which would read as "no marked paths". So it is asked only for places in the contiguous US, the south of Canada, Florida, the Gulf and Texas. Anywhere else (Hawaii, Alaska, Mexico south of Texas, the Bahamas, anywhere abroad) only the world-wide server, `overpass.private.coffee`, is asked, exactly as before. If the North America server fails or is slow, `overpass.private.coffee` is asked at once, as before.
- **The Details line says what an unreadable answer was.** For an answer that was not path data, it now gives the kind of answer and its first characters, for example `overpass.private.coffee unreadable answer (text/html "<!DOCTYPE html> <html> <head><title>Just a moment...")`. That shows whether the server sent a web page, an error message or nothing. The line can now be up to 300 characters, so a screenshot shows both servers.
- **Nothing else changes.** The rests after "busy" and "refused", the app name, and the message wording are as in the update above.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Use a North America map server for trail paths"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open Rancocas State Park (or any trail in a park with marked paths), with signal: the paths load and no "Details" line shows.
- [ ] Start a hike there: the path picker loads the same way.
- [ ] If "Couldn't load the trail paths" still shows, take a screenshot that includes the "Details" line. If a server sent a web page or an error message, the first words of it will be in the line.

**Things this does not do**

- **It has not been tried against the real servers.** The tests use stand-in servers. The North America server's address is the one on OpenStreetMap's list; whether it answers a phone on your network today is what the check above shows.
- **It does not say why `overpass.private.coffee` sent something unreadable.** That is the point of the new Details text: the next failure shows the first words of what it sent.
- **Free public servers are still not promised.** Two free servers are better than one, and a North America copy answers faster, but they can still be slow or down. The lasting fix is still our own function in front of the data that keeps answers for everyone (or a paid Overpass service), as described above. That is a separate piece of work.
- **The edges of "near North America" are a rectangle, not a border.** A place just outside the real edges (the north of Canada, the south of Texas, Mexico) is asked of the world-wide server only, which is slower but correct. A place just inside never gets a wrong empty answer.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched.

## Back and save buttons on the trail page (16 December 2026)

On a trail's page the back and save buttons were drawn in the wrong places. The save button sat too high, half off the right edge of the screen (its own row was shared with the whole header, which includes the notch area, and the header took the width), and the back button scrolled up with the photo until it landed on top of the clock.

**What it does**

- **Both buttons are in one bar at the top of the screen, and stay there when the page scrolls.** Back at the left, save at the right, level with each other, the same size, with the same side gutter as the rest of the page, below the clock and the notch.
- **Both are on dark circles** (the same dark, see-through circle), so each can be seen over the photo and over the white page as you scroll.
- **Back:** goes back to where you came from; if the trail page was opened directly and there is nowhere to go back to, it goes to Home.
- **Save:** works as before (saving the trail keeps it on the phone for offline use).
- **Nothing else on the page changes.** The photo, the facts, the paths and the map are as before.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Fix the back and save buttons on trail pages"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail: the back button is at the top left and the save button at the top right, both on dark circles, level with each other and below the clock.
- [ ] Scroll down the page and back: both buttons stay where they are, over the photo and then over the page. Nothing slides under the clock.
- [ ] Press the save button: the bookmark fills in; press it again: it clears.
- [ ] Press the back button: you go back to the list you came from.
- [ ] On a smaller or older phone (no notch), or with a larger text size: the buttons are still below the clock and not cut off.

**Things this does not do**

- **It has not been looked at on a phone.** The tests check where the buttons are placed (below the notch, one row, both on screen, not inside the scrolling part), not how they look. If the circles look heavy over a bright photo, say so and I will change the shade.
- **The "Start Hike" and "Get Directions" bar at the bottom of the page still overlaps the last card.** That is a separate issue.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored and no function is touched.

## Park-style trail map on the trail page (16 December 2026)

The "Trail Route" picture on a trail's page was a dark map with one dashed line. It is now drawn like the printed map at a park entrance, in black, white and grey: the land in light greys (woods a little darker, water darker still), roads white with a grey edge, the park boundary dashed, parking and other places as small letters in boxes, a scale bar and a north arrow. The trails are numbered, since colour cannot tell them apart, with a key under the map.

**What it does**

- **The map is a flat picture drawn on the phone** (not Apple Maps), so it also works with no signal. It shows the trail you have chosen as a heavy black line, and the other paths near it as thinner dark lines, each in its own style (solid, dashed, dotted, dash-dot) with a number in a black circle.
- **The key under the map** lists each number, a sample of its line, its name and its length (km or miles, as in Settings), and says which one is chosen. Below that it lists the kinds of land, the places and the park boundary that are drawn. Press a row, or press a line on the map, to choose that path; the rest of the page (distance, elevation, "Choose a Path") follows it.
- **The land, water and roads come from OpenStreetMap**, asked for after the trails are drawn. Until they arrive (or if they never do) the map shows the trails on plain white paper with the key, scale and north arrow, so it is never empty. When they arrive they fill in behind the trails.
- **If they cannot be loaded**, a note under the map says "The land, water and roads could not load, so the map shows the trails only.", with a Details line that says which server gave what answer, and a "Try again" button.
- **Saving a trail keeps these details on the phone**, so a saved trail's map looks the same with no signal. Trails saved before this update keep a trails-only map until they are opened once with a signal and saved again.
- **The satellite button (top right of the map) still works.** It swaps to the Apple satellite map, as before. The key and the note are shown only with the grey map.
- **The picture is taller (300 instead of 220)**, so the details can be read.
- **The hike screen is not changed.** It keeps the plain trail sketch.

**Publishing it**

From `expo/` (the update only; no function is changed and nothing needs deploying):

```
eas update --branch main --environment production --message "Park-style trail map on the trail page"
```

Close and open the app twice.

**Checking it on the phone**

- [ ] Open a trail that is in a park with named paths: the map is grey and white with numbered black circles on the lines, a north arrow at the top left, a scale bar at the bottom left, and the key under it.
- [ ] After a few seconds the land fills in (greys), water appears darker, roads appear with their names, and parking shows as a black square with a P. The boundary of the park, if the park has one, is a dashed black line.
- [ ] Press a thin line on the map: the thick black line moves to it, its row in the key is marked chosen, and the distance and elevation on the page change.
- [ ] Press a row in the key: the same thing.
- [ ] The satellite button swaps to the satellite map and back; the key disappears with the satellite map and returns with the grey one.
- [ ] Switch Settings between kilometres and miles: the lengths in the key and the scale bar follow.
- [ ] Save the trail, turn on airplane mode, close the app and open the trail from your saved trails: the grey map, with its land and roads, is still there.
- [ ] With no signal, open a trail you have not saved: the "could not load" note appears, with Details and "Try again"; the trails are still drawn.
- [ ] Open a long trail (tens of kilometres across): the trails are drawn on plain paper, with no land or roads and no error note.
- [ ] On a smaller phone: the key is readable and nothing in it runs off the screen.

**Things this does not do**

- **It has not been tried on a phone, and the new land, water and roads request has not been tried against the real servers.** The servers that hold the OpenStreetMap data cannot be reached from where this was built, so the question we ask them was checked only against made-up answers. If it is worded in a way the servers do not accept, the map shows the trails only and the Details line says so; that is the first thing to look for. The look was checked only on a made-up park drawn on a computer, not on the real component or a real park.
- **It will not look like the printed map with real parks everywhere.** A park shows only what OpenStreetMap has for it: some have named paths, parking and a boundary, many have only some of that. Trail numbers are in the order of "Choose a Path", not the park's own numbering.
- **Colours cannot tell the paths apart**, so the key and the line styles do. More than twelve paths nearby are drawn but only twelve get a number.
- **Very long trails** (more than about 13 km across) are drawn without the land and roads, to keep the request small.
- **Free servers can be slow.** The land, water and roads can take up to 20 seconds and may fail at busy times; the same fix as for the paths applies (a function of ours in front of the data, or a paid service). That is a separate piece of work.
- **Going back.** `git revert` the commit and `eas update`. Nothing is stored on a server and no function is touched. Trails saved after this update keep an extra piece of data on the phone that older versions simply ignore.
