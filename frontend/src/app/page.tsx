import Link from "next/link";
import type { Metadata } from "next";
import styles from "./home.module.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const features = [
  { title: "Start as a guest", description: "Create a guest identity and start chatting without a phone number." },
  { title: "Share a room code", description: "Invite people to a room with a code, then exchange messages and files." },
  { title: "Work in Code Space", description: "Create files, edit code, and share a space with collaborators." },
];

export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Pager",
    applicationCategory: "CommunicationApplication",
    operatingSystem: "Web",
    url: "https://pager-chat.vercel.app/",
    description: "Browser-based chat with guest rooms, file sharing, and collaborative Code Space.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <main className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Pager home">Pager<span>.</span></Link>
        <nav aria-label="Main navigation" className={styles.nav}>
          <Link href="/chat/code">Code Space</Link>
          <Link className={styles.navCta} href="/chat">Open chat</Link>
        </nav>
      </header>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>CHAT AND CREATE TOGETHER</p>
          <h1>Conversations and code in one place.</h1>
          <p className={styles.lead}>Pager brings guest chat, shared rooms, file messages, and collaborative Code Space into your browser.</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/chat">Start chatting <span aria-hidden="true">→</span></Link>
            <Link className={styles.secondary} href="/chat/code">Explore Code Space</Link>
          </div>
          <p className={styles.note}>Guest access is available now. Phone sign in is currently disabled.</p>
        </div>
        <div className={styles.preview} aria-label="Preview of a Pager conversation">
          <div className={styles.previewHeader}><span className={styles.avatar}>P</span><div><strong>Project room</strong><small>3 participants</small></div></div>
          <div className={styles.previewMessages}>
            <div className={styles.received}>I added the first draft to Code Space.<small>10:24</small></div>
            <div className={styles.sent}>Great, I’ll review it here.<small>10:25 ✓</small></div>
            <div className={styles.received}>Share feedback in the room when you’re ready.<small>10:26</small></div>
          </div>
          <div className={styles.previewComposer}>Message your room <span aria-hidden="true">➤</span></div>
        </div>
      </section>
      <section className={styles.features} aria-labelledby="features-heading">
        <div className={styles.sectionHead}><p className={styles.eyebrow}>BUILT FOR THE WAY YOU WORK</p><h2 id="features-heading">Move from a message to a shared file.</h2></div>
        <div className={styles.featureGrid}>{features.map((feature, index) => <article className={styles.feature} key={feature.title}><span className={styles.featureNumber}>0{index + 1}</span><h3>{feature.title}</h3><p>{feature.description}</p></article>)}</div>
      </section>
      <footer className={styles.footer}><span>Pager.</span><p>Chat and Code Space for the web.</p><Link href="/calculators/age">Age calculator</Link></footer>
    </main>
  );
}
