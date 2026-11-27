# Using Huddlecast

Sign in at `/login` with `cenius@cenius.ai` / `cenius` (printed on the login card).
Cenius is the lead of **Platform Crew** (daily standup, `Europe/Berlin`, deadline
`09:30`) and a member of **Growth Guild** (`America/New_York`, deadline `10:00`,
Monday–Thursday).

## 1. Today — where does the standup stand?

`/` opens on the squad you should care about today. It shows:

- the squad name, your role badge, and the **deadline badge**: `Open` before the
  deadline, `Closed` after it, both rendered in the squad's own timezone;
- a **member table** with `submitted` / `pending` for today's squad-local date, plus a
  `late` badge for anyone who answered after the deadline;
- the primary button — **Submit standup** if you have not answered, **Edit your
  answers** if you have;
- four KPIs (submitted, pending, this week's rate, blockers in the queue);
- the **four-week participation chart** and the same numbers as a table;
- the top of the blocker queue.

Switch squads with the squad list in the left rail. On a weekday the squad does not
run (Growth Guild on a Friday) the page shows **No standup today** and names the next
active day — nothing is counted as missed.

## 2. Answering the standup

`/squads/:id/standup` renders one textarea per active question, in the squad's order,
plus the blockers box.

- Every active question must be answered. A missing answer re-renders the page with
  the error at that field, keeps everything you typed, and writes nothing.
- Saving again the same day **updates** the same submission. The page says so, and the
  dashboard switches to "Edit your answers".
- **One blocker per line.** Each non-empty line becomes a blocker row tied to your
  submission and appears in the escalation queue.
- Already-picked-up blocker lines are listed under the box: if you delete such a line
  and save, the claimed blocker stays in the queue for the person who claimed it.
- Past the deadline the form still saves — the entry is simply badged `late`.

## 3. Reading the digest

`/digest` groups the selected day's answers per member per question.

- The **weekday tabs** are computed from the squad's timezone and mark inactive days.
- An inactive weekday shows an **Inactive day** notice naming the squad's active days —
  no member list, no "no answers" rows.
- An active weekday with no answers shows an empty state inviting members to submit.
- The header line reads `N of M members answered`.

## 4. Picking up a blocker

`/blockers` is the escalation queue for the selected squad.

1. Any squad member can **Claim** an open blocker. It becomes `claimed` with a claimer
   and a timestamp, and only that person sees **Resolve** on the row.
2. **Resolve** closes it: the blocker leaves the queue, gets a resolved timestamp, and
   appears under "Recently resolved". The dashboard's queue count drops.
3. Posting `/blockers/:id/resolve` as someone else returns `403` with
   *Only the person who claimed this can resolve it.* and changes nothing.

## 5. Configuring a squad (leads only)

`/squads/:id/settings` holds the schedule and the question set.

- **IANA timezone** — validated against the runtime's `Intl` data
  (`Europe/Berlin`, `Asia/Kolkata`, `UTC`, …).
- **Deadline** — 24-hour `HH:MM`, interpreted in the squad's timezone.
- **Active weekdays** — at least one. Unchecked days are never counted as missed.
- **Question set** — add a prompt, edit a prompt or its position, deactivate a prompt.
  The last active prompt cannot be deactivated (a standup needs a question), and past
  answers to a deactivated prompt stay in the digest.

Members see the same screen read-only with a note explaining that only leads can
change it; their POSTs get `403` and the squad row is untouched.

## 6. The chart endpoint

`GET /api/squads/:id/participation` returns the four weeks of data the chart draws:

```json
{
  "squadId": 1,
  "activeMembers": 4,
  "hasData": true,
  "weeks": [
    { "weekStart": "2026-11-02", "label": "Week of 2 Nov", "rate": 68,
      "submissions": 19, "submitters": 4, "activeMembers": 4,
      "opportunities": 28, "activeDays": 7 }
  ]
}
```

Only active weekdays that have already happened count towards `opportunities`, and
only your own squads are reachable — anything else 404s.
