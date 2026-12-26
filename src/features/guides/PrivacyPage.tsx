import { ButtonLink } from "@/ui";
import { ProseList, ProsePage, ProseSection, TextLink } from "./Prose";

/** Where the backup and erase tools are on the settings page. */
const DATA_SETTINGS = "/settings/#settings-data";

/** The privacy page, in plain language. */
export function PrivacyPage() {
  return (
    <ProsePage
      title="Privacy"
      lead="Typid has no accounts, no analytics and no cookies. Everything you do here stays in your own browser."
    >
      <ProseSection title="The short version">
        <ProseList>
          <li>No accounts. You never have to give a name, an email address or a password.</li>
          <li>No analytics and no tracking. Nothing counts your visits or follows what you do.</li>
          <li>No cookies.</li>
          <li>No ads.</li>
          <li>No requests to other companies. Every file the site needs comes from the site itself.</li>
          <li>What you do is saved in this browser, on this device, and nowhere else.</li>
        </ProseList>
      </ProseSection>

      <ProseSection title="What is saved in your browser">
        <p>
          Typid uses two kinds of storage that every modern browser has. Both belong to this site, in this browser
          only. Other websites cannot read them.
        </p>
        <ProseList>
          <li>
            <strong className="font-semibold">Local storage</strong> holds the small things: your settings, the units
            you have finished and their stars, your XP and level, your streak, your badges, and the name on your
            certificate, if you add one.
          </li>
          <li>
            <strong className="font-semibold">IndexedDB</strong> holds the longer records: your test results, how
            quickly and how accurately you type each key and pair of letters, what you know about each key and when
            it is due for review, words you missed, your daily activity, texts you saved, your place in books, and
            game scores.
          </li>
        </ProseList>
        <p>
          Anything you type into Typid is treated the same way, including your own practice text and the name on a
          certificate. None of it leaves your device. Typid has no server that could receive it.
        </p>
      </ProseSection>

      <ProseSection title="Fonts, sounds and voices">
        <ProseList>
          <li>The fonts are served from this site. No font service is contacted.</li>
          <li>Key sounds are made inside your browser. No sound files are fetched from anywhere.</li>
          <li>
            Spoken instructions and the Letter dictation exercise use the voice built into your browser or device, and
            only when you turn them on. Some browsers make speech with an online service of their own. Typid cannot
            control that part, so leave the voice off if you want to be sure.
          </li>
        </ProseList>
      </ProseSection>

      <ProseSection title="Working offline">
        <p>
          Typid keeps a copy of its own pages in your browser, so that it opens without a connection. That copy holds
          the site&apos;s files. It does not hold your data and it is not sent anywhere.
        </p>
      </ProseSection>

      <ProseSection title="The web server">
        <p>
          Typid is a set of plain files. The computer that sends them to you may keep an ordinary access log, as almost
          every web server does: the time, the file that was asked for and your IP address. Such a log belongs to the
          hosting service, not to Typid&apos;s code. Nothing you type and nothing about your progress is ever in it.
        </p>
      </ProseSection>

      <ProseSection title="Backing up" id="backing-up">
        <p>
          Because your data lives in one browser, it can be lost. A browser may clear saved data when the device is
          short of space, and it does when you clear your browsing data. Safari clears it after about a week without a
          visit. A backup file is the sure way to keep your progress.
        </p>
        <ProseList ordered>
          <li>
            Open <TextLink href={DATA_SETTINGS}>Settings</TextLink> and find Your data.
          </li>
          <li>Choose Download a backup. You get one file with your settings, your progress and your history.</li>
          <li>Keep the file somewhere safe. It stays on your device, and Typid never sees it.</li>
          <li>To bring it back, in this browser or any other, choose Restore from a backup.</li>
        </ProseList>
        <p>
          In the same place, Keep my data safe asks your browser not to clear Typid&apos;s data to make space, and
          Export results as CSV saves your results as a table for a spreadsheet.
        </p>
      </ProseSection>

      <ProseSection title="Erasing everything" id="erasing">
        <p>
          Open <TextLink href={DATA_SETTINGS}>Settings</TextLink>, find Your data and choose Erase everything. Typid
          asks you to type the word &quot;erase&quot; first, so it cannot happen by accident. It deletes all your
          settings, progress and history from this browser.
        </p>
        <p>
          There was never a copy anywhere else, so once it is erased it is gone, unless you kept a backup file.
          Clearing the site data for Typid in your browser&apos;s own settings does the same thing.
        </p>
      </ProseSection>

      <ProseSection title="Links to other sites">
        <p>
          The <TextLink href="/credits/">credits page</TextLink> links to the sources of the word lists, the books,
          the typefaces, the icons and the software. Those sites have their own privacy rules. Typid loads nothing from
          them. They only open if you follow a link.
        </p>
      </ProseSection>

      <ProseSection title="Children">
        <p>
          Nothing you type leaves your device, so Typid has no personal information about anyone of any age. A child
          can use every part of the site without giving a name. The certificate has a box for a name. It can stay
          empty or hold a nickname.
        </p>
      </ProseSection>

      <ProseSection title="If this changes">
        <p>
          If Typid ever handles data differently, this page will say so before it happens. Last updated in December
          2026.
        </p>
      </ProseSection>

      <div>
        <ButtonLink href={DATA_SETTINGS}>Open your data settings</ButtonLink>
      </div>
    </ProsePage>
  );
}
