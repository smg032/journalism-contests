# Journalism contest site (working name: Deadline)

Live at **https://journalism-contests.vercel.app**

One site for scholastic journalism contests: contest managers build and publish contests, schools keep
students' work in portfolios and enter it, judges judge blind, and results, certificates and galleries go out
when the manager releases them. It shares Meet Manager's Supabase project, so one login works on both sites.

**Scope for now: two things, done well.**

- **The virtual UIL journalism meet** (the Caney Creek format): timed news, feature and editorial writing,
  headlines and copy editing on the site, plus design and photo uploads. 18 contests.
- **ATPI's contests**: Fall Contest, Top Program, Rising Star, Top Video, Winter Conference and Social Media.

Managers can change anything after creating a contest. Formats for other groups (UIL's in-person meet, ILPC,
TAJE) were removed to keep the site focused; they're in this repo's history if they're wanted later, and an old
format name falls back to the virtual meet.

## Who does what

One account can hold every role at once. The front page has a sign-in for each, and a Site manager
sign-in at the bottom.

| Role | What they do |
|---|---|
| **Site manager** | Sees every contest; opens any as manager; publishes, hides, deletes or hands a contest to a new manager; decides who may start contests; adds site managers; sets the site name, a front-page notice and the starter comment library. Owners come from `ADMIN_EMAILS` and can't be removed in the site. |
| **Contest manager** | **Host a Contest** from a format. It stays a **draft** (managers and site managers only) until someone presses **Publish**. Sets dates, fees, divisions, awards and prompts; runs schools, invoices, judges, results, messages and certificates; downloads entries. Co-hosts can do the same. |
| **School (adviser)** | **Student Work** (a portfolio per student, plus whole publications), **Your Work** (the adviser's own portfolio, for faculty contests) and **Contest Entries**. |
| **Judge** | Signs up with a contest's link, lists schools they're tied to, judges blind once the manager releases entries. |
| **Student** | No account. Joins a timed contest at `/go` with the code their adviser reads out. |

## How a contest runs

1. **Draft.** A manager picks a format, sets dates (weekdays fill in from the calendar), fees, divisions and awards, and posts prompts. Headline assignments paste in as UIL writes them; copy editing Part 1 uses `{wrong|right*}` choices.
2. **Publish.** The contest goes on the front page; schools can register and judges can sign up. **Unpublish** returns it to a draft without deleting anything.
3. **Schools enter.** First time in a contest: confirm the school (remembered from the last contest), then check the students competing and their divisions. Then either:
   - **Upload by Student:** pick a student, tap pieces from their portfolio or drop in new work (saved to the portfolio too), and choose a contest for each piece.
   - **Upload by Category:** pick a contest, take pieces from any student's portfolio or drop in many files and say whose each one is.
   - Pieces put in the same set contest (portfolio, photo story) become one entry. While registration is open, a student can be entered now and send work when the contest's window opens.
   - **Entries link to the portfolio; nothing is copied.** Taking a piece out of an entry leaves it in the portfolio. A piece that's entered can't be deleted until it's taken out. Storage paths carry no names, so judges' file links reveal nothing.
4. **Contest window.** Advisers start timed sessions (news, feature, editorial, headlines, copy editing) and give students the join code; work saves every few seconds and turns itself in at time. Paper entries can be scanned in. Photos are checked against the rules as they're entered.
5. **Judging.** Assign judges (or auto-assign), then **release** entries: judges see nothing until a contest is released. Judges never see entries from schools they're tied to, or their own school. A judge who doesn't follow through can be **reassigned**, carrying over their decisions. Methods: place, rate, rank, screen then place, select, score.
6. **Results.** Approve, release, print certificates; the public results page has a gallery of winning photos and designs.

Managers can **Download entries** on the Entries tab: a zip with a folder per contest, named by number, student and school, or by number only for judges.

Every format can be tried first as a private **test meet** with made-up schools, files and judges.

## Set it up

1. **GitHub:** this repo. The built site is the `project` folder; `node build.js` writes it.
2. **Supabase:** the same project Meet Manager uses.
   - Storage: a private bucket named `contest-files`. The free plan caps files at 50 MB, so very large yearbook PDFs may need compressing.
   - Tables: none to add. The `docs` and `rate_hits` tables Meet Manager made are reused.
3. **Vercel:** project `journalism-contests`, **Root Directory** `project`. Environment variables:

   | Variable | Needed | What it's for |
   |---|---|---|
   | `SUPABASE_URL` | yes | Same as Meet Manager |
   | `SUPABASE_ANON_KEY` | yes | Same as Meet Manager (sign-in) |
   | `SUPABASE_SERVICE_KEY` | yes | Same as Meet Manager. Mark it Sensitive; keep it only in Vercel and your password manager |
   | `ADMIN_EMAILS` | yes | Site owners (comma-separated). More site managers can be added inside the site |
   | `CONTEST_BUCKET` | no | Defaults to `contest-files` |
   | `SITE_NAME` | no | Defaults to Deadline; site managers can also set the name in Settings |
   | `RESEND_API_KEY`, `EMAIL_FROM` | for email | Sends messages and automatic emails from the site through Resend (verify your sending domain there first). Without them, Messages opens your own email with everyone in BCC |
   | `EMAIL_REPLY_TO`, `SITE_URL` | no | Reply-to address, and the site address used in email links |

4. Deploy, then open `/api?health`. It should say `"ok":true,"keySet":true,"db":true,"files":true` (and `"email":true` once email is set up).

## Where things live

- **Database** (Supabase `docs` table, one row per record): `_contests` holds the contest list and site settings; `c:<contestId>` holds a contest's config, prompts, registrations, work, sessions, judges, marks and judging; `lib:<email>` holds a school's portfolios, pieces and saved school details.
- **Files** (bucket `contest-files`): portfolio pieces under `lib/<hash>/`, contest-only files (prompts, scans, proof of payment, judge agreements) under `<contestId>/`.

## Code

    src/            the page: app shell, manager, school, portfolios, judging, site manager, students
    src-server/     the one API function (api.js), bundled into project/api
    lib/store.js    Supabase database and storage calls (and an in-memory store for tests)
    vendor/         pdf.js (Apache 2.0) and pdf-lib (MIT), for page thumbnails and cutting spreads
    build.js        writes project/index.html, project/api and project/vendor

## Develop and test

    node build.js                  # writes ./project
    bash test/run.sh flow.test.js  # starts a local server with an in-memory store, runs one browser test

Suites: `flow` (a virtual meet end to end), `school` (portfolios, upload by student and by category, downloads,
one account in every role), `judging` (ATPI's screen-then-place, and ranking), `station` (test meets, release,
reassign), `templates` (the two formats), `site`, `reset`.
