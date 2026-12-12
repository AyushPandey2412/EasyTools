import Link from "next/link";
import type { Metadata } from "next";
import styles from "./home.module.css";
import { PagerLogo } from "@/components/chat/PagerLogo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: { absolute: "Pager | Chat, Share Files, and Work in Code Space" },
  description: "Start a guest chat, invite people with a room code, and work on shared files in Pager Code Space.",
};

const steps = [
  { number: "01", title: "Enter as a guest", detail: "Choose a display name to start. Keep your recovery code if you want to return to the same guest account later." },
  { number: "02", title: "Bring people into a room", detail: "Create a room, then share its code. People can join to exchange messages, images, and files." },
  { number: "03", title: "Continue in Code Space", detail: "Create a Code Space when the discussion needs shared files. You can link it to a room, organize files in folders, and share a space or file link." },
];

export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Pager",
    applicationCategory: "CommunicationApplication",
    operatingSystem: "Web",
    url: "https://pager-chat.vercel.app/",
    description: "Guest chat, shared rooms, file messages, and Code Space in the browser.",
  };

  return (
    <main className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Pager home"><PagerLogo variant="horizontal" height={48} priority /></Link>
        <nav className={styles.nav} aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#code-space">Code Space</a>
          <Link className={styles.navAction} href="/chat">Open chat</Link>
        </nav>
      </header>

      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroCopy}>
          <p className={styles.sectionLabel}>A room for the conversation and the work</p>
          <h1 id="hero-heading">Talk it through.<br /><em>Work it out.</em></h1>
          <p className={styles.lead}>Start a guest chat, bring people together with a room code, and move into shared files when a message needs more space.</p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryAction} href="/chat">Open chat</Link>
            <a className={styles.textAction} href="#how-it-works">See how it works</a>
          </div>
          <p className={styles.guestNote}>Guest access is available now. Phone sign in is currently disabled.</p>
        </div>
        <div className={styles.thread} aria-label="Pager workflow: a room conversation connects to a Code Space file">
          <div className={styles.threadHeading}><span className={styles.threadMark} aria-hidden="true">P</span><span>One shared thread</span></div>
          <div className={styles.threadSteps}>
            <div className={styles.threadItem}><span className={styles.threadNode} aria-hidden="true" /><div><small>ROOM</small><strong>Discuss the task</strong><p>Messages, images, and files stay with the conversation.</p></div></div>
            <div className={styles.threadItem}><span className={styles.threadNode} aria-hidden="true" /><div><small>HANDOFF</small><strong>Open Code Space</strong><p>A shared workspace can be linked to the room.</p></div></div>
            <div className={styles.threadItem}><span className={styles.threadNode} aria-hidden="true" /><div><small>FILE</small><strong>Keep working together</strong><p>Edit a file, save changes, and return to its history.</p></div></div>
          </div>
          <span className={styles.threadCaption}>From conversation to shared work</span>
        </div>
      </section>

      <section id="how-it-works" className={styles.how} aria-labelledby="how-heading">
        <div className={styles.sectionIntro}><span className={styles.sectionIndex}>01 / HOW IT WORKS</span><h2 id="how-heading">From first message to shared work.</h2><p>Pager keeps the entry simple. You can start talking before setting up a workspace.</p></div>
        <ol className={styles.stepList}>{steps.map((step) => <li key={step.number} className={styles.step}><span className={styles.stepNumber}>{step.number}</span><div><h3>{step.title}</h3><p>{step.detail}</p></div></li>)}</ol>
      </section>

      <section id="code-space" className={styles.codeSpace} aria-labelledby="code-heading">
        <div className={styles.codeSpaceCopy}>
          <span className={styles.sectionIndex}>02 / CODE SPACE</span>
          <h2 id="code-heading">What is Code Space?</h2>
          <p>Code Space is Pager&apos;s shared file workspace. Use it when a chat message turns into a draft, code snippet, note, or prompt that several people need to inspect.</p>
          <ul className={styles.capabilityList}>
            <li><strong>Organize the work.</strong> Create files and folders inside a space.</li>
            <li><strong>Choose access.</strong> Share a space code and set editor or viewer roles for members.</li>
            <li><strong>Return to earlier work.</strong> Open a file&apos;s saved version history.</li>
          </ul>
          <Link className={styles.secondaryAction} href="/chat/code">Open Code Space</Link>
        </div>
        <div className={styles.fileMap} aria-label="Code Space structure">
          <div className={styles.fileMapTop}><span className={styles.fileMapTitle}>CODE SPACE</span><span>Shared workspace</span></div>
          <div className={styles.fileMapBody}>
            <div className={styles.fileLine}><span className={styles.fileBranch} />Project room <span className={styles.fileHint}>linked room</span></div>
            <div className={styles.fileLine}><span className={styles.fileBranch} />Code Space <span className={styles.fileHint}>share code</span></div>
            <div className={`${styles.fileLine} ${styles.fileNested}`}><span className={styles.fileBranch} />Folder <span className={styles.fileHint}>organize</span></div>
            <div className={`${styles.fileLine} ${styles.fileNested} ${styles.fileSelected}`}><span className={styles.fileBranch} />File <span className={styles.fileHint}>edit · save · history</span></div>
          </div>
          <p>This diagram shows the relationship between a room, a space, and its files.</p>
        </div>
      </section>

      <section className={styles.close} aria-labelledby="close-heading"><div><h2 id="close-heading">Ready to start a room?</h2><p>Choose a guest name, then create a room or join with a code.</p></div><Link className={styles.primaryAction} href="/chat">Open chat</Link></section>
      <footer className={styles.footer}><Link className={styles.brand} href="/" aria-label="Pager home"><PagerLogo variant="horizontal" height={42} /></Link><p>Chat and Code Space for the web.</p></footer>
    </main>
  );
}
