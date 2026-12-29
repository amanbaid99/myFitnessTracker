/**
 * The Help and FAQ page's questions, grouped by topic. Plain text answers;
 * keep them short and true to how the app works (no em dashes).
 */

export interface FaqItem {
  q: string;
  a: string[];
}

export interface FaqSection {
  id: string;
  title: string;
  items: FaqItem[];
}

export const FAQ: FaqSection[] = [
  {
    id: "start",
    title: "Getting started",
    items: [
      {
        q: "How do I find a past workout?",
        a: ["History groups sessions into This week, Last week and older months using your device timezone. Search by workout name, or use Filter workouts for dates and entry type. Dates include both the start and end day. A logged workout shows Recap ready when a new analysis is saved and you have not opened it on this device yet, Recap on its way for a few minutes after you finish, or No recap. Recaps you have opened show no label. Filters in use stay listed above the results with Clear, even when the filter panel is closed. Working-set counts exclude warm-ups and deleted sets. Tap any row to open it. Search, filters and the calendar cover your whole history. In the calendar, a day where every working set was a bodyweight exercise (a quick log of push-ups, say) is green and named BW. The list shows 30 entries at a time and loads older ones as you scroll."],
      },
      {
        q: "Why is an exercise missing from my body map?",
        a: ["It needs muscle groups. Tap Map next to an unmapped exercise in the workout recap or in the Muscles tab on Progress, or edit the exercise in your plan. When several need muscles, Today shows a card: Suggest with AI fills in all of them with one AI request, then you check each, edit any, and approve. Nothing is saved until you approve, and the card can be dismissed. Suggest muscles offers AI suggestions from its name and equipment. Review them, choose Use these muscles, edit the selection if needed, then confirm and save. You can also select muscles manually without AI. Saving needs a connection; the mapping applies to that exercise throughout your plan and history."],
      },
      {
        q: "How does the body map decide how red a muscle is?",
        a: ["Each working set counts its reps divided by ten, or its hold time divided by thirty seconds. Supporting muscles receive half. The muscle with the most work in that workout (or week, on the weekly page) is the deepest red, and every other muscle is shaded against it. Sets without reps or time count as one unit. Warm-ups and deleted sets do not contribute. Weight, technique, effort and individual differences are not measured by these colours."],
      },
      {
        q: "Can I see the muscles I trained after a workout?",
        a: ["Yes. History combines your analysis and body map in one workout recap. The map is visible as soon as a workout is finished, even while the analysis is pending. The deepest red is the muscle that did the most work. It is an illustration, not a measurement of muscle activation or growth. Tap View detailed anatomy to load the interactive 3D atlas for a closer look. For the whole week, tap Read full analysis on Today: it shows the full weekly analysis with a body heatmap of every muscle you trained this week."],
      },
      {
        q: "Where are the other workout days and weight graph?",
        a: ["Today combines your weekly insight, streak and training days in one card, followed by your next workout. Choose another workout is inside that workout card. Latest workout recap opens your analysis and body map; Weight trend opens your graph. Start and Resume use the same workout card below the weekly summary, so returning to an open workout does not move the action to the top. Plan editing and new plans are under View full plan, then All plans."],
      },
      {
        q: "Can I do fewer sets than planned?",
        a: ["All working sets stay visible as compact rows in set order. Tap the circle at the right of a set to log it with its prefilled values, or edit the values first. The screen moves the next set into view. Tap a checked circle to undo. You can log sets later or out of order. Tap a set number (the small arrow under it) for Skip set and add-on weight. An add-on shows inside the weight box, and Edit beside it changes every unlogged set at once. Skip remaining sets is under the exercise's ⋯ button. Undo skip brings a set back. The choice stays on this phone for that workout, including offline. Skipped sets do not count as logged sets, and your plan stays the same for next time."],
      },
      {
        q: "What does the weekly analysis cover?",
        a: ["Your week on Today shows the headline and next step of this week's analysis, or last week's early in the week. View weekly analysis opens the full page: the headline, the full reasoning and Next time last, all open, then the muscles you worked. See last week switches to the week before.", "The week reviews completed app workouts, including quick logs. Imported history can contribute to existing volume and lift comparisons, but not app-session goals or streaks. Small quick logs still count as training; they count towards the weekly goal only with at least six working sets. Warm-ups and deleted sets stay excluded. The evidence labels describe how much comparable history is available, not a prediction of results. Older saved reviews remain readable. If the analysis looks out of date, open it and use Refresh analysis, or finish another workout."],
      },
      {
        q: "Can I change Reps to Time while adding an exercise?",
        a: ["Yes. Choose Time in Track by and enter seconds per set. For an existing exercise, a separate timed or reps version is added or reused, so previous records and other plan days keep their original units."],
      },
      {
        q: "How do I create a workout plan?",
        a: [
          "Go to Plan, then All plans, then Create a plan. Pick a template (Full Body, Upper Lower, Push Pull Legs or Bro Split), or describe your plan in your own words and let the AI build a draft.",
          "Either way, review compact day summaries and expand a day to reorder, rename, add or remove exercises, or change sets and reps before creating it. Creating makes that plan active.",
        ],
      },
      {
        q: "I already lift. Can I start from my current weights?",
        a: [
          "Yes. After creating a plan, you can enter previous records or starting weights, or skip for now. You can also open these from an exercise's edit sheet or from your plan. During a workout, an exercise you have never logged shows Add record under its ⋯ button; it opens a short form and you stay in the workout. Once it has history, add records from the exercise in your plan. Enter weight and reps for one set and skip any you don't know.",
          "Your next workout's suggested weights, warm-ups and records build on these. They don't count as a workout, so they don't change your streak or totals.",
        ],
      },
      {
        q: "Can I log a workout I did outside the app?",
        a: [
          "Yes. On Today, tap Quick log below Start workout, or use Log a workout in History. Tap Choose an exercise to pick from a list (your recent exercises first, then all of them A to Z, with search and equipment filters, or type a new one), and add its sets one by one, like in a workout: each set has its own weight and reps (or seconds), and optionally how it felt. Add set copies the last set, so you only change what was different. An exercise you have done before starts with last time's sets. Then say when you did it. You can give it a name, like Evening pull-ups.",
          "It counts towards your streak and records, and towards your weekly goal when it has 6 or more working sets. It does not move your plan on. The AI review looks at everything you did that day, so morning push-ups and evening pull-ups are reviewed together.",
        ],
      },
      {
        q: "Can I rename or delete a workout?",
        a: [
          "Yes. Open the workout in History. Tap the pencil next to its name to rename it; leave the name empty to go back to the plan day's name. Tap the bin to delete it.",
          "A deleted workout leaves History, your records, volume and streak at once. It can't be undone in the app, so you're asked to confirm first.",
        ],
      },
      {
        q: "Can I bring my workouts from Strong or Hevy?",
        a: [
          "Yes. Export your data from Strong or Hevy as a CSV file, then go to Settings, Training, Import workouts, and choose the file. For anything else, download the Repd template there and copy your sets into it.",
          "Before anything is saved you review it: each exercise is matched to one of yours, added as new or left out, and days you already logged in Repd are skipped. Imported workouts show in History and count towards your records and volume, not your streaks or weekly goals. You can undo an import from the same screen.",
        ],
      },
      {
        q: "Can I export my data?",
        a: [
          "Yes. Open Settings, Training, Export my data, and choose Workouts or Body weight. You get a CSV file that opens in any spreadsheet. On iPhone, the Home Screen app opens the share sheet so you can save it to Files or send it.",
          "The workouts file has every set of every finished workout: date and time, workout, length, exercise, set type, weight in your unit, reps or seconds, assistance and effort. Weight is the full load; on bodyweight moves it is left empty and Added weight shows what you added. You need to be online to export.",
        ],
      },
      {
        q: "How do I put Repd on my home screen?",
        a: [
          "On iPhone, open the app in Safari, tap Share, then Add to Home Screen. On Android, open the browser menu and tap Install app or Add to Home screen.",
          "Settings has an Add to Home Screen button that shows these steps again.",
        ],
      },
      {
        q: "Does it work without signal in the gym?",
        a: [
          "Yes for logging. Sets you log are saved on your phone first and sent as soon as you're back online. A small cloud icon shows when something is still waiting to sync.",
          "Things that need the server, like creating a plan, fixing a past set or asking the AI, need a connection.",
        ],
      },
    ],
  },
  {
    id: "workout",
    title: "During a workout",
    items: [
      { q: "Does the rest timer sound with my phone locked?", a: ["Yes, if Workout reminders are on (they are by default once you allow notifications). When rest ends while your phone is locked or Repd is in the background, you get a Rest over notification with your phone's notification sound. It can arrive up to about 10 seconds late and needs a connection when the rest starts.", "With Repd open on screen, the timer beeps as before and no notification is sent. Skipping or pausing rest cancels the alert."] },
      { q: "Can Repd nudge me to work out each day?", a: ["Yes, it is on by default with Workout reminders. At 8 am, your phone's time, you get a short note naming your next workout in the plan. Tap it to open Today.", "It is skipped on days you have already started a workout, while one is open, and once this week's workout goal is met, so rest days stay quiet. To turn it off, open Settings, Training, Workout reminders and switch off Morning nudge. It is set per device, like the other reminders."] },
      { q: "Can Repd remind me if I forget to finish a workout?", a: ["Yes, it is on by default. The first time you tap Start workout, your phone asks to allow notifications; say Allow. Reminders come after 20 minutes without a new set. To change the time or turn them off, open Settings, Training, Workout reminders.", "While a workout is open, it stays in your notifications; tap it to go back. If you swipe it away, it comes back the next time you leave the app. If you log no sets for the time you chose, you get a reminder to keep going or finish, and a second one at three times that. Logging a set starts the count again. Workouts started more than 12 hours ago get no reminders.", "Reminders are set per device. On iPhone and iPad, add Repd to your Home Screen first and open it from there (iOS 16.4 or later). Signing out turns them off on that device. While you are anywhere else in the app, a bar above the tabs shows the open workout with a Resume button."] },
      {q: "How do I log assisted dips or pull-ups?", a: ["Choose Assisted bodyweight under Load tracking when adding or editing the exercise. Enter the assistance supplied by the machine, not weight lifted. Less assistance is harder; 0 is full bodyweight. Tap a set number to choose its type: Assisted, Bodyweight or Weighted. So 2 assisted sets, 2 at bodyweight and 1 with a 10 kg belt can all be one exercise. Plain bodyweight exercises like Pull-up or Dip offer the same choice.", "Each row shows its type: Help and a number for machine help, + and a number for added weight, or Bodyweight. Defaults and the machine step can be saved for planned exercises. An exercise added just for today keeps its temporary settings without changing your plan.", "History and assisted progress show help and reps. These sets count towards muscle coverage, but machine assistance is excluded from lifted volume, estimated 1RM and weight records. Compare the same machine and setup."]},
      {
        q: "How are the weight and reps for each set chosen?",
        a: [
          "They come from the last time you did that exercise, starting from the heaviest weight you used. If you hit every target last time, or were only one rep short in total (11, 12, 12 on 3 x 12), and it didn't feel too hard, the weight goes up by that exercise's weight step, with fewer reps that should feel Good at the new weight, worked out from your estimated max and how the sets felt. It never drops below two-thirds of your target (5 kg x 12 becomes 7.5 kg x 8), and you build back up from there. If you used an add-on, such as a 3.75 kg clip on a 7.5 kg stack, it comes off and the main weight goes up a full step instead (50 kg plus the clip becomes 57.5 kg); add the clip back when you are ready. If not, you stay at that weight and aim for one more rep than your weakest set.",
          "The sets are filled in for you, so logging a set is one tap. Change any number before you tap if today is different.",
        ],
      },
      {
        q: "How do I work out the plates for a barbell?",
        a: [
          "On a barbell exercise, tap the ⋯ button, then Plates. It shows the plates for each side of the next set's weight, such as 25 + 15 for 100 kg on a 20 kg bar. You can try another weight or change the bar (20, 15 or 10 kg, or 45, 35 or 25 lb). Your bar choice is remembered on this phone. If a weight cannot be made exactly with standard plates, it says how much is left over.",
        ],
      },
      {
        q: "Why does Repd say No new best in a few sessions?",
        a: [
          "When an exercise's estimated max has not beaten its best for 3 or more sessions in a row, the exercise shows a short hint before you start it. Go lighter sets today's sets about 10% lighter, rounded down to the exercise's weight step, so you can recover and build back up. Swap exercise opens Replace for today. Not now hides it for this workout. Nothing changes in your plan.",
        ],
      },
      {
        q: "What do Easy, Good, Hard and Max do?",
        a: [
          "After you log a set, Easy, Good, Hard and Max appear right under that set until you pick one or log the next set. If you skip it, the next set stays as planned. Easy makes the next set harder: one more rep, or more weight once you're at your target reps, with the reps lowered to what should feel Good at the new weight (30 + 3.75 kg x 15 on a 7.5 kg stack becomes 37.5 kg x 12). Later sets follow. Max keeps the weight and matches the reps you just did. Good copies your reps to the next set when you beat the plan (aimed for 7, did 8: the next set is 8). Hard leaves the next set as it is. Once you pick, the feel shows as a small tag on that set, such as Hard. Tap the tag to change it.",
          "It also helps next time's suggestion: a session that felt very hard repeats the weight instead of adding more.",
        ],
      },
      {
        q: "I changed the weight on one set. Why did the next sets change too?",
        a: [
          "When you log a set at a new weight, the sets after it take that weight and the reps you just did, since the planned reps were for the old weight. Anything you've typed into a later set yourself is left alone.",
        ],
      },
      {
        q: "What are the W1 and W2 sets?",
        a: [
          "Warm-up sets before your working sets: about 50% of your working weight for 10 reps, then 75% for 5, rounded to weights you can reach from your working weight in its weight step (27 kg in 3.5 kg steps gives 13 and 20). They warm up the first exercise of the day and don't count towards your records or volume. To change how many (Off, 1, 2 or 3), open the exercise in Edit plan and choose Warm-up sets. You can skip them, and you can add one to any exercise from its ⋯ menu (Warm-up set).",
        ],
      },
      {
        q: "How do I log a plank or other hold?",
        a: [
          "Planks, wall sits and dead hangs are timed: each set has seconds instead of reps. They're set up that way automatically; for any other exercise, open Edit plan, tap the exercise and choose Track by: Time.",
          "In a workout, tap the play button next to the time to start a countdown. When it reaches zero the set is logged with a beep. Stop it early and the time you held goes in the set, ready to tick.",
        ],
      },
      {
        q: "Can I do the exercises in a different order?",
        a: [
          "Yes. Tap any exercise to open it and log it. Exercises you start move up in the order you did them, and the ones you skipped past come next, so if the cable is busy and you do Pec Deck before Lateral Raise, Lateral Raise is next and you won't miss it. This only changes today's workout, not your plan.",
        ],
      },
      {
        q: "How do I log a drop set?",
        a: [
          "After you tick a set and say how it felt, tap + Drop on that set's line. A drop set appears under that set, about 20% lighter with a few more reps: more if the set felt Easy or Good, fewer if it felt Hard, the same after Max. Change the numbers if you need to, then tick it. Once it is ticked, tap + Drop again for a double drop, or the × beside D to remove one you have not logged.",
          "Drop sets count towards your weekly volume, but never towards PRs, estimated 1RM or the last time shown next session, so a lighter drop never lowers your starting weight. Your AI workout review and the coach read a drop set as part of the working set before it, not as an extra set, and say how many reps and how much weight it added.",
        ],
      },
      {
        q: "How does the rest timer work?",
        a: [
          "It starts when you log a set, shows at the bottom with what comes next (the exercise, set and numbers) and beeps when rest is over. The pause button pauses and resumes it. The ⋯ button adds 15 seconds, restarts it, mutes the beeps or skips it.",
          "Tap the ⋯ button on the exercise, then Rest. A preset saves immediately, or use Custom duration. It updates that exercise in the workout routine, including the next time you train it. Offline changes sync when you reconnect. Exercises added only to this session keep their rest change in this session. You can also edit rest in your plan.",
        ],
      },
      {
        q: "Can I add an exercise just for today?",
        a: [
          "Yes. During a workout, add an exercise and choose This workout only. Confirm its sets and reps before saving. For a new exercise you can choose reps or time and enter seconds per set. Existing exercises keep their tracking type; use their edit sheet to change it everywhere. Anything you log counts towards that exercise's history and eligible records.",
        ],
      },
      { q: "What if the equipment I need is busy?", a: ["Tap the ⋯ button on the exercise, then Replace. Search by name or choose the equipment you can use. Search covers your library and about 110 common exercises; if yours is not listed, use what you typed as a new exercise. Tap an exercise to review the replacement and its muscles, then choose Use replacement. Cancel keeps the current exercise; Choose another keeps your search and equipment choice. It changes today only, not your regular plan. Logged sets must be unticked first. Check the replacement weight; it uses its own history. Known library exercises work offline. AI suggestions and new exercises need a connection."] },
      { q: "Can I pair exercises as a superset?", a: ["Yes. In a workout, open an exercise’s More menu and choose Superset. In Plan, open Edit plan, tap an exercise, then Pair as superset. Choose its partner and Rest after pair. Each exercise keeps its own sets, weights and progress.", "Do one set of each exercise, then rest. Both exercises show all their set rows. You can log in either order, skip, undo or change individual sets as usual. Warm-ups alternate too: logging one moves you to the other exercise’s next warm-up, then to the first working set. Warm-up rests stay separate. If one exercise has extra sets, finish those normally.", "Plan pairings apply to new workouts. During training, changes apply today unless you explicitly choose Also save to this plan day. That choice is available only for two exercises from the plan day. Temporary exercises stay today only. Use Edit superset to change the rest or Unpair exercises to separate them. Offline changes save on your device and sync when connected."] },
      { q: "How do I change the order of exercises?", a: ["Tap Reorder below a day’s exercises, in Plan under Edit plan or during a workout. Hold the handle on the right of an exercise and drag it into place, then choose Save order. Cancel keeps the old order. You can still move one exercise a step at a time with Up and Down in its edit sheet.", "During a workout, the new order also changes that day in your plan, and exercises you have already started stay at the top for today. Reordering needs a connection. Supersets stay together when you work out."] },
      { q: "Can I customize a workout I have already started?", a: ["Choose Customize workout. Adapt the remaining workout, or review an adapted copy of the whole plan and choose a day. Exercises with logged or skipped sets and extras you added stay intact. Review the draft, then choose Use this workout. Sets must finish syncing before the reviewed changes are applied. Check starting weights; each exercise uses its own history."] },
    ],
  },
  {
    id: "records",
    title: "Records and progress",
    items: [
      {
        q: "How are PRs worked out?",
        a: [
          "Your PR for an exercise is your best working set by estimated one-rep max, worked out from the weight and reps (weight × (1 + reps ÷ 30)). So 80 kg × 8 can beat 85 kg × 3.",
          "Warm-up sets and deleted sets never count. PRs are always calculated from your logged sets, never typed in.",
        ],
      },
      {
        q: "Can I add a set after finishing a workout?",
        a: [
          "Yes. Open the workout in History, find the exercise under Logged sets and choose Add missed set. Check the prefilled weight or assistance and reps or seconds, then save. You can choose a working set or warm-up, and for bodyweight movements whether the set was Assisted, Bodyweight or Weighted. This needs a connection and changes only that saved workout, not your plan.",
          "The set keeps the original workout date. Eligible records, volume and muscle coverage update from your logged sets. If a saved AI recap exists, it is marked as needing a refresh. Choose Refresh analysis to update it; adding a set does not request AI automatically. Starting-weight entries cannot use Add missed set.",
        ],
      },
      {
        q: "I logged a set wrong. How do I fix it?",
        a: [
          "Open History, pick the workout and tap the set. Change the weight or reps and tap Save fix, or delete it. To find a wrong PR quickly, tap the PR on Plan: it opens the workout it came from.",
          "Your records and progress update straight away. The original entry is kept in the background but never shown or counted.",
        ],
      },
      {
        q: "What do the numbers on Progress mean?",
        a: [
          "Progress opens with four charts: training volume, strength, body weight and consistency. Choose 4 or 12 weeks, then tap a card for details. The current week's volume and workout bars are still in progress. The overview's volume comparison uses the last two completed weeks; more volume is not automatically better. Body weight shows recorded check-ins, without estimating missing readings or judging increases and decreases.",
          "Strength lists your three most trained lifts in the period, each with its latest estimated one-rep max and how much it changed, not a combined score. Tap a lift for its chart. Inside Strength you can pick a lift to always show first; that choice is remembered on this device for your account. Search, sorting and 4-week, 12-week or all-time exercise history remain available. One session is not a trend. A missing estimate is not zero progress. Muscle balance opens the Muscles view, where main muscles count fully and supporting muscles half. Consistency keeps weekly targets, recent weeks, streaks and the activity calendar. Streaks use your full finished-workout history in your device timezone.",
          "Open an exercise for its chart, period filter and Session details picker. Tap a point or select a session to inspect its estimated 1RM and best set. Session rows open the original workout.",
        ],
      },
      {
        q: "Why should I log my body weight?",
        a: [
          "Tap Log weight on Today, any time. One weight per day; logging again the same day replaces it. Today shows your latest weight, how it changed over about a month and a graph of the last 90 days. When you weigh in more than once a week, a dashed 7-day average runs under your weigh-ins (Today and the Body weight view on Progress), so one heavy or light morning matters less.",
          "Your weight is also the load of bodyweight exercises like pull-ups and dips: the AI review counts body weight plus any add-on in kg moved. Your records don't change with your body weight.",
        ],
      },
      {
        q: "How does the streak work?",
        a: [
          "It counts weeks in a row (Monday to Sunday) with at least one finished workout. This week still counts while it's going, so train any day this week to keep it alive. Starting weights don't count.",
        ],
      },
      { q: "How is weekly training volume calculated?", a: ["Tap Training volume on Progress for load times reps for eligible working sets in completed app workouts. Weeks run Monday to Sunday in India time. Filter by exercise or muscle. Warm-ups, deleted sets, cancelled sessions, imports, starting records, bodyweight, bands and timed work are excluded. Per-hand weights use the entered load without doubling. Muscle breakdowns credit the primary muscle fully and supporting muscles by half, so muscle totals overlap. This week is unfinished; more volume does not always mean better training."] },
      { q: "What does goal completion mean?", a: ["Progress, Consistency opens with this week's completed workouts, target and completion percentage. You can change the current target under Set this week's target. Expand Recent weeks and targets for earlier weeks. Closed weeks keep their recorded targets; older weeks without a snapshot show completed workouts only, with one explanation. We do not guess which days were missed. The streak and expandable 12-week calendar use your device timezone, while weekly targets and reports use India time."] },
      { q: "Why does Progress mention muscle coverage?", a: ["Weekly muscle comparisons use Monday to Sunday in India time, matching weekly reports and Today activity markers. Streaks and the activity calendar use your device timezone. The Muscles tab reviews the last 28 days after at least three completed sessions. It flags selected muscle groups with no logged sets, using your active plan or an explicit balanced-coverage goal. Open Coverage details and goals to inspect missing groups, choose your goal, exclude intentionally omitted groups or pause for recovery. Cancel leaves your saved preferences unchanged. Unmapped exercises prevent conclusions. This describes logged coverage, not a diagnosis or a judgement about your programme."] },
    ],
  },
  {
    id: "plans",
    title: "Plans and exercises",
    items: [
      {
        q: "How do I edit my plan?",
        a: [
          "Plan, then Edit plan. Tap a name to rename it, tap an exercise to change its sets, reps, rest, seat setting or muscles, and open Day settings to choose whether a day is optional, move it earlier or later, or remove it. The exercise sheet shows everything in one scroll: Add previous record, sets and rest, exercise details, alternates, tracking, then move, swap or remove. Changes save straight away.",
          "You can keep several plans and switch the active one under All plans.",
        ],
      },
      {
        q: "Can I rotate between two exercises, like Lat Pulldown and Pull-up?",
        a: [
          "Yes. In Edit plan, tap the exercise and use Alternates to add up to three others. They take turns: if you did Lat Pulldown last time, Pull-up comes up next time on that day. Sets, reps and rest stay the same, and each exercise keeps its own history and PRs.",
          "During a workout, tap the other name under the exercise to switch. Once you log a set the choice is locked; untick the set to switch back.",
        ],
      },
      {
        q: "Can Repd show me how to do an exercise?",
        a: [
          "Yes, for over 800 exercises: drawings for about 160 common lifts and photos for the rest. In a workout, tap How to do it under the exercise's Last and PR. In your plan, open the exercise and tap How to do it. You see the two positions of a rep, the steps, what to keep in mind and the muscles in 3D. The pause button stops the pictures, and they sit side by side if your phone is set to reduce motion.",
          "A guide is matched by the exercise's name and equipment. If none clearly fits, How to does not show, rather than showing the wrong lift. A guide you have opened before also works offline. It is general information, not medical advice. Exercise data by RepDB (repdb.co).",
        ],
      },
      {
        q: "How do I see which muscles an exercise works?",
        a: [
          "In a workout, tap the ⋯ button on an exercise, then Muscles. It explains each muscle in a line, main one first, and See in 3D opens the anatomy explorer facing the main muscle, with the muscles it works in red. To look around the whole body, tap Explore 3D anatomy on Progress. Also on Progress, open Muscles, then Muscle overview for the static front/back diagram of this week's sets. View detailed anatomy opens the 3D atlas only when requested. The shading is illustrative, not a measurement of muscle activation.",
        ],
      },
      {
        q: "What is a weight step?",
        a: [
          "The smallest jump in weight for that exercise, like the lightest plates or the gap between pins on a stack. Suggested weights and warm-ups go up by this. Pick a common one or tap Custom to enter your own.",
        ],
      },
      {
        q: "What does 'per hand' mean?",
        a: [
          "For dumbbells and similar, log the weight of one dumbbell. Weight is per hand makes that convention visible during logging. Weekly volume reports use the entered load.",
        ],
      },
      {
        q: "Can I change the warm-up and cool-down?",
        a: [
          "Yes. In Edit plan, each day has a Warm-up & cool-down row. By default it's built from that day's exercises and updates when you change them. Edit the text (one step per line) to make it your own, tap Write with AI for one tailored to the day, or go back to automatic any time.", "You can also change it during a workout: open the Warm-up or Cool-down card and tap Edit. For a plan workout it saves to that day in your plan, so it is there next time too; for a custom workout it saves to that workout. Ticks on the list start again after a change. Editing needs a connection.",
        ],
      },
      { q: "Can I add an optional day to my plan?", a: ["Yes. Open Plan, then Edit plan and Add a day. Give it a name and tick Optional day. Add exercises as usual. For an existing day, open Day settings and choose Optional day.", "Optional days appear in your plan and at the bottom of Choose another workout on Today, marked Optional. Start one manually whenever you like. They stay out of the automatic rotation, so finishing one leaves your next regular day unchanged. Workouts still appear in History and count towards progress under the usual rules. Adding an optional day does not raise your weekly goal.", "A workout keeps the rotation setting it had when you started it. Making an optional day regular later does not make its old optional sessions advance the rotation. If every day is optional, choose which one to start yourself."] },
      { q: "Can I do a custom workout today?", a: ["On Today, choose Customise below Start workout. Your plan and source workout are shown first. Choose equipment, focus and time, or describe what you want. AI uses the source plan to draft a version you can review. Edit sets, reps or seconds and rest, replace or remove exercises, add your own, and reorder them before starting. A today-only workout keeps your regular plan and rotation unchanged. It still counts as a workout and appears in History."] },
      { q: "Can I save an AI customization for future workouts?", a: ["From the review, choose Save for later. Add this workout to my plan adds another day. Replace an existing day updates the selected day; a whole-plan draft offers Update days in this plan. Review the affected days and confirm before replacing them. Current and past workouts keep their original prescription, preparation and alternates. The weekly goal and existing day order stay the same. Save as a new plan saves the reviewed days as an inactive plan; activate it later from Plan if you want. Generating or dismissing a draft does not save or change a plan. AI needs a connection and uses the shared daily allowance. Once started, set logging uses the same offline outbox as other workouts."] },
    ],
  },
  {
    id: "ai",
    title: "AI and Coach",
    items: [
      {
        q: "What does the AI do?",
        a: [
          "After each workout it compares like-for-like lifts, reps or hold time and recorded effort with earlier sessions. The recap opens with how long the workout took and the time per working set (rest included), then a short takeaway, what we saw and what to keep in mind, then one thing to do next time. The weekly analysis page shows the takeaway, the full reasoning and then the next step, with nothing to tap open. Reports use everyday words: an estimated max is the most you could likely lift for one rep, worked out from your sets. Session notes and energy are treated as self-report. The weekly analysis uses the same numbers as Progress and saved goals, distinguish partial periods and explain limited evidence. More volume is not automatically better, and one workout does not establish a trend. AI Coach answers questions about your training and reads your last 4 weeks of training (or your last 3 workouts when you start from that question) and keeps the conversation when you navigate within the app. It can also build a plan from your description and write a day's warm-up and cool-down.",
        ],
      },
      {
        q: "Why is there a limit of 20 AI requests a day?",
        a: [
          "Workout reviews and new plans are written by a low-cost paid AI model, with free models as a backup. Coach and warm-ups use free models first, which have a shared daily allowance, with the paid model as a backup. To keep that fair, Coach questions, building a plan with AI and writing warm-ups share 20 requests per person per day. Workout reviews don't count towards it. AI muscle suggestions share the same daily allowance and are only saved after you confirm them.",
        ],
      },
      {
        q: "The AI was slow or said it was busy. What now?",
        a: [
          "AI models are sometimes busy. The app runs several at once and brings in a backup if one is slow, so this should be rare. If you do see a message, try again in a minute; a failed attempt doesn't use one of your daily requests.",
        ],
      },
      {
        q: "What does the AI see, and can I trust it?",
        a: [
          "It sees exercise names, your sets and how they felt, your experience level and, for workout reviews, your exercise notes. Also dated body-weight readings as numbers for relevant comparisons. The weekly context includes training dates, saved goals, existing volume and lift estimates, and mapped muscle coverage. Unavailable data is not treated as zero. Never your name, email, gender or height, and contact details are removed from anything you type.",
          "It can be wrong, and it's general fitness information, not medical advice. Check its suggestions before you act on them.",
        ],
      },
    ],
  },
  {
    id: "account",
    title: "Account, app and data",
    items: [
      {
        q: "How do I switch between kg and lb?",
        a: [
          "Settings, then Training, then Measurement system. Everything is stored in kg and shown in the unit you pick, so switching never changes your history.",
        ],
      },
      {
        q: "Can I change the colours?",
        a: [
          "Yes: Settings, then Appearance, then Theme and colours. Pick a Dark or Light background and one of 5 accent colours. It's saved on that device. On iPhone, close and reopen the installed app to update the status bar colour.",
        ],
      },
      {
        q: "Can I see the tour again, or what's new?",
        a: [
          "Yes. Open Settings from your profile and choose Replay the tour for the intro, or What's new to replay released update tours. Update tours use sample screens with Previous, Next and Skip. Updates are grouped into approved release batches. Past text notes remain in an archive. First-time tips still appear when relevant.",
        ],
      },
      {
        q: "How do I get the latest version?",
        a: [
          "When a new version is out, a banner above the tabs says so. Tap Update. A spinner and Updating message appear while the app refreshes, and the update controls pause to prevent repeated taps. You can also go to Settings, then App, then Check for updates; Last updated there shows when the version you have went live. Nothing you've saved is lost.",
        ],
      },
      {
        q: "Does the app record how I use it?",
        a: [
          "Yes, to find what's confusing or broken: which screens you open, what you tap, and recordings of sessions that can be replayed. It's linked to an anonymous ID, not your name or email, and anything you type, plus Coach chats and notes, is hidden in recordings.",
          "The Privacy Policy has the details.",
        ],
      },
      {
        q: "How do I delete my data or my account?",
        a: [
          "Use Give feedback in Settings, under Help, to ask, and it will be done within 30 days. The Privacy Policy explains what is stored and who handles it.",
        ],
      },
      {
        q: "Something's broken or I have an idea. Who do I tell?",
        a: ["Settings, then Report a bug or Give feedback. Every note is read."],
      },
      { q: "Can I change between kilograms and pounds?", a: ["Yes. Open Settings, Training, Measurement system, choose Metric (kg, cm) or Imperial (lb, ft/in), then Save units. This single preference controls workout weights, body weight, height and body measurements. Your recorded values stay unchanged."] },
      { q: "How do monthly measurement reminders work?", a: ["Open Measurements from Settings to record optional weight, waist, chest, hips, arm circumference or a body fat estimate and its method. Weight also updates your daily weight log. A reminder appears on Today in a new month after at least 28 days without a measurement or weight log. Snooze for seven days or turn reminders off. Circumferences support cm and inches; body fat readings are estimates that depend on the method."] },
      { q: "How do I record or edit measurements?", a: ["Open Measurements from Settings. Start with a fresh weight reading or choose Add more measurements. All readings are optional; previous entries are never assumed to be new readings. Edit beside a past date brings you to its form. Save changes replaces that date's measurement entry; Cancel starts a blank check-in. Body-fat estimates show their measurement method. Monthly reminder preferences are below history."] },
    ],
  },
];

/** Sections with only the questions matching a search (question or answer text). Pure. */
export function searchFaq(sections: FaqSection[], query: string): FaqSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return sections;
  return sections
    .map((s) => ({
      ...s,
      items: s.items.filter((i) => {
        const text = `${i.q} ${i.a.join(" ")}`.toLowerCase();
        return words.every((w) => text.includes(w));
      }),
    }))
    .filter((s) => s.items.length > 0);
}
