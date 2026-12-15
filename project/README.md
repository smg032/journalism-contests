# Journalism contest site (working name: Deadline)

Registration, contestant numbers, invoices, timed contests on the site (news, feature, editorial,
headlines, copy editing), photo and design uploads with rule checks. Judging and results are next.

It is a second website that shares Meet Manager's Supabase project, so one login works on both.

## Set it up (about 15 minutes)

1. **GitHub:** the code lives in `smg032/journalism-contests`. The built site is the `project` folder.
2. **Supabase:** open the same project Meet Manager uses.
   - Storage > New bucket > name it `contest-files`, leave **Public** off.
   - Nothing else: the `docs` and `rate_hits` tables Meet Manager made are reused.
3. **Vercel:** Add New > Project > import `journalism-contests`. Set **Root Directory** to `project`. Under Environment Variables add the same values Meet Manager uses:
   - `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY`
   - `ADMIN_EMAILS` (your email)
   - optional `SITE_NAME` (defaults to Deadline) and `CONTEST_BUCKET` (defaults to contest-files)
   Keep the service key only in Vercel and your password manager.
4. Deploy, open the site, sign in with your Meet Manager account and press **Host a new contest**.

Students join timed contests at `yoursite/go` with the code their adviser gets when starting a session.

## How a virtual meet runs

- **Host:** create the contest from the virtual meet template, check dates (weekdays fill in from the calendar),
  fees and contests, then post prompts. Headline assignments are pasted as UIL writes them and the line counts
  fill in. Copy editing Part 1 uses `{wrong|right*}` choices; Parts 2 and 3 are passages students mark up, with
  answer keys only judges see.
- **Advisers:** register, list students per contest (numbers assigned on save), see the live invoice, upload proof
  of payment. During the window: start a timed contest for checked students and read out the join code; add
  extra minutes per student; upload scans of paper entries; upload photos and designs with captions.
- **Students:** join with the code, pick their name, write. Work saves every few seconds and turns itself in when
  time runs out. Copy editing Parts 2 and 3 use a red pen, red text boxes and unlabeled proofreading marks.

## Develop and test

    node build.js                 # writes ./project
    test/run.sh flow.test.js      # fresh local server + the full browser test
