# Security

Please do not write about a security problem in a public issue. On GitHub, open the tab "Security and
quality" of this repository and choose "Report a vulnerability". Only the person who looks after Typid
sees it. That is one person in their free time, so an answer can take a week.

What matters most:

- reading, changing or deleting a synced copy without its sync code (`worker/`, `src/features/sync/`),
- a challenge link, an assignment link, a results file or a backup file that runs code, or damages the
  progress of the person who opens it,
- anything that makes the site send data that the privacy page does not mention.

Please test with your own copy: `npm run build` and then `npm run preview` run the site and the sync
service on your computer. Do not test on the public site. It runs on a free plan, and learners use it.

Known limits: whoever has a sync code can read, change and delete that copy. Many requests at once can
use up the free plan for a day. Syncing then stands still until midnight UTC, and nothing on the
learners' devices is lost.

Only the newest version, the one on the site, gets repairs.
