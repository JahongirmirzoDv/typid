import { ButtonLink } from "@/ui";
import { BUILT_ON } from "./builtOn";
import { ProseList, ProsePage, ProseSection, TextLink } from "./Prose";
import { CONTACT_EMAIL } from "./report";
import { ReportMistake } from "./ReportMistake";
import { SOURCE_URL, TIP_PLACES } from "./support";

/** Where the backup and erase tools are on the settings page. */
const DATA_SETTINGS = "/settings/#settings-data";

/** The privacy page, in plain language. */
export function PrivacyPage() {
  return (
    <ProsePage
      title="Privacy"
      lead="Typid has no accounts, no analytics and no cookies. What you do here stays in your own browser, unless you choose to sync your devices."
    >
      <ProseSection title="The short version">
        <ProseList>
          <li>No accounts. You never have to give a name, an email address or a password.</li>
          <li>No analytics and no tracking. Nothing counts your visits or follows what you do.</li>
          <li>No cookies.</li>
          <li>No ads.</li>
          <li>
            No requests to other companies, with one exception: when something goes wrong, some browsers send a short
            report to the company that hosts the site. See The web server below. Every file the site needs comes from
            the site itself.
          </li>
          <li>
            What you do is saved in this browser, on this device. Nothing you do here leaves your device unless you turn
            on syncing or share something yourself.
          </li>
        </ProseList>
      </ProseSection>

      <ProseSection title="What is saved in your browser">
        <p>
          Typid uses three kinds of storage that every modern browser has. All of them belong to this site, in this
          browser only. Other websites cannot read them.
        </p>
        <ProseList>
          <li>
            <strong className="font-semibold">Local storage</strong> holds the small things: your settings, the units
            you have finished and their stars, your XP and level, your streak, your badges, the name on your
            certificate, if you add one, the place where you stopped in a unit of the Vim course, a text of the Vim
            course that you began to work on, as you left it, a round of Vim practice until its result is saved, which
            assignments were opened here, when you closed the reminder about a backup, whether you said that you have no
            UK keyboard, whether a real keyboard has been used on this phone or tablet, your sync code while syncing is on, and
            a note when it was ended on another device.
          </li>
          <li>
            <strong className="font-semibold">Session storage</strong> holds what is only for this visit: the place where
            you stopped in a typing lesson with what you typed in it so far, and whether you closed the line above the
            test or the reminder about an old backup. It is gone when you close the tab.
          </li>
          <li>
            <strong className="font-semibold">IndexedDB</strong> holds the longer records: your test results, how
            quickly and how accurately you type each key and pair of letters, what you know about each key and when
            it is due for review, words you missed, your daily activity, how the session of each day was planned and what
            you did of it, texts you saved or pasted, your places in books, game scores, practice choices and assignments. For the Vim course it holds what you know about each
            command and when it is due for review, the slow habits it noticed and how often you dropped them, your best
            results, how you first finished the edit of each day, whether you looked at the keys for these, and the stages
            you knew already, if you let it find your place.
          </li>
        </ProseList>
        <p>
          Anything you type into Typid is treated the same way, including your own practice text and the name on a
          certificate. The keys you press in the Vim box are not saved, only how many there were. A text of your own that
          you open in the Vim free box is not saved either.
        </p>
        <p>
          What you write in the practice <TextLink href="/practice/your-words/">Your own words</TextLink> stays on that page.
          It is neither saved nor sent: only numbers are kept, such as your speed and how long you typed.
        </p>
      </ProseSection>

      <ProseSection title="Syncing your devices" id="syncing">
        <p>
          Syncing is off until you turn it on in <TextLink href={DATA_SETTINGS}>Settings</TextLink>. It keeps the same
          progress on your devices, and for that a copy has to be kept on the site.
        </p>
        <ProseList>
          <li>
            The copy holds your progress, your history, your key statistics, the words you missed, your places in books,
            your game scores, your practice choices and the name on your certificate. It also holds the texts you saved,
            and the text you last pasted into the test or into practice. The assignments you made as a teacher, or
            opened as a pupil, are in it too, with their notes. So is what the Vim course holds about you: finished
            units, commands, habits, best results, how you first finished the edit of each day, and the stages you knew
            already, but not the place where you stopped in a unit, or a text or a round that you have not finished. It
            does not hold your settings.
          </li>
          <li>
            It is locked on your device before it is sent. The key is made from your sync code, which is never sent. So
            the people who run Typid, and the company that hosts it, cannot read the copy.
          </li>
          <li>
            Anyone who has your sync code can see and change your progress. Keep it to yourself. While syncing is on,
            your sync code is kept in this browser. Anyone who uses this browser on this device can see it in Settings.
          </li>
          <li>
            For each copy the site keeps: the locked copy and its size, a scrambled form of its address, a version number
            that goes up with each save, the day it was last used, on how many different days it was used, the hour in
            which it was last saved, and how often it was saved in that hour. It does not keep a name, an email address or
            an IP address.
          </li>
          <li>
            A copy that was used on one or two days only is deleted 60 days after the last of them. Any other copy is
            deleted after 400 days without use.
          </li>
          <li>
            To delete it yourself, choose Turn sync off in Settings, then Turn off everywhere and delete the copy. What is
            on your devices stays there. Turning sync off on one device only does not delete the copy.
          </li>
          <li>
            When you delete the copy, an empty mark stays for up to 400 days. It tells your other devices to stop
            syncing. It holds only what the site kept about the copy, such as the scrambled address and the day it was
            last used. Nothing you did on Typid is in that mark.
          </li>
          <li>
            The company that hosts the site can bring back deleted data for a few days. The copy is still locked then.
          </li>
        </ProseList>
      </ProseSection>

      <ProseSection title="Things you share" id="sharing">
        <ProseList>
          <li>
            A challenge to a friend and a teacher&apos;s assignment are links. What is in them stands after the # sign of
            the address. Browsers do not send that part to the site. Only the people who have the link can read it: your
            speed, your accuracy and the name you typed, or the lessons and the note of the teacher.
          </li>
          <li>
            A result you share as a picture, and the file with results for a teacher, are made on your device. They go
            only where you send them.
          </li>
        </ProseList>
      </ProseSection>

      {CONTACT_EMAIL && (
        <ProseSection title="Reporting a mistake" id="reporting">
          <p>
            Report a mistake opens an email in your own mail program. It holds the address of the page you were on, the day
            this version of Typid was made, and what you write. Whoever gets it also sees your email address, and your name if
            your mail program adds it, as with every email. You see all of it before you send it. Typid sends nothing by itself.
          </p>
          <ReportMistake builtOn={BUILT_ON} details />
        </ProseSection>
      )}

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
          Typid keeps a copy of its own pages in your browser, so that it opens without a connection. A unit of the Vim
          course is added to that copy when you open it. When there is a new version of Typid, your browser fetches the
          copy again, with up to 30 of the Vim units you opened. For that it keeps a list of those units beside the
          copy. Nothing else about you is kept there, and nothing of it is sent anywhere. Erase everything leaves the
          copy as it is. Clearing the site data for Typid in your browser&apos;s own settings deletes it too.
        </p>
      </ProseSection>

      <ProseSection title="The web server">
        <p>
          Typid is a set of plain files and one small service for syncing. The computer that sends them to you may keep an ordinary access log, as almost
          every web server does: the time, the file that was asked for and your IP address. Such a log belongs to the
          hosting service, not to Typid&apos;s code. Nothing you type and nothing about your progress is ever in it. If you
          turn on syncing, the log can also show that your device asked for its copy, but not what is in it. The syncing
          service counts the requests from each IP address for a minute, so that nobody can overload it. Typid does not
          save that count.
        </p>
        <p>
          When the site answers with an error, or cannot be reached, some browsers, such as Chrome and Edge, send a
          short report to the hosting company, Cloudflare. It holds the address that was asked for, what went wrong and
          the kind of browser, and, as with every request, your IP address can be seen. This also happens when you first
          turn on syncing, because there is no copy yet. Cloudflare asks browsers for these reports, not Typid. Nothing
          you type and nothing about your progress is in them.
        </p>
      </ProseSection>

      <ProseSection title="Backing up" id="backing-up">
        <p>
          If your data lives in one browser only, it can be lost. A browser may clear saved data when the device is
          short of space, and it does when you clear your browsing data. Safari may also clear it when you
          use Safari for seven days without opening Typid. A backup file is the sure way to keep your progress.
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
          settings, progress and history from this browser. Clearing the site data for Typid in your browser&apos;s own
          settings does the same.
        </p>
        <p>
          On the page of an assignment, somebody else can start clean in this browser. Your progress goes into a file first,
          and syncing is turned off here.
        </p>
        <p>
          Once it is erased it is gone, unless you kept a backup file or had syncing on. Erasing and
          clearing both turn syncing off on this device. Neither deletes the copy on the site. To delete that as well, turn sync off everywhere first.
        </p>
      </ProseSection>

      <ProseSection title="Links to other sites">
        <p>
          The <TextLink href="/credits/">credits page</TextLink> links to the sources of the word lists, the books,
          the typefaces, the icons and the software.{" "}
          {SOURCE_URL && (
            <>
              The <TextLink href="/support/">support page</TextLink> links to the code of Typid on GitHub.{" "}
            </>
          )}
          Those sites have their own privacy rules. Typid loads nothing from them. They only open if you follow a link,
          and they are not told which page you came from.
        </p>
        {TIP_PLACES.length > 0 && (
          <p>
            You give a tip on another site, not on Typid. That site asks for what it needs, such as your card, by its own
            rules, and may show your name to the person who makes Typid. Typid never sees your card, and keeps no note in
            your browser that you gave.
          </p>
        )}
      </ProseSection>

      <ProseSection title="Children">
        <p>
          Typid cannot read anything you type, so it has no personal information about anyone of any age. A child
          can use every part of the site without giving a name. The certificate has a box for a name. It can stay
          empty or hold a nickname. The file with results for a teacher needs a name, and a nickname is enough.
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
