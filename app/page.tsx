"use client";

import { useRef, useState } from "react";
import { storeCurrentPdf } from "@/lib/pdf-storage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText, Upload, ShieldCheck, Languages, Image as ImageIcon,
  Search, PenLine, FilePlus2, ArrowRight, Sparkles
} from "lucide-react";

const tools = [
  { icon: PenLine, title: "Edit PDF text", detail: "Change existing text, font, size and colour." },
  { icon: ImageIcon, title: "Edit images", detail: "Add, replace, resize or remove images." },
  { icon: Search, title: "Find & replace", detail: "Find words and update matching text." },
  { icon: Languages, title: "Hindi + English OCR", detail: "Make scanned documents searchable." },
  { icon: FilePlus2, title: "Organize pages", detail: "Reorder, rotate, add or remove pages." },
  { icon: ShieldCheck, title: "Private workspace", detail: "Start with browser-based file handling." }
];

export default function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function openFile(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please choose a PDF file.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setError("This starter version supports files up to 100 MB.");
      return;
    }
    setError("");
    try {
      await storeCurrentPdf(file);
      router.push("/editor");
    } catch (storageError) {
      setError(storageError instanceof Error ? storageError.message : "Could not open this PDF in your browser.");
    }
  }

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark"><FileText size={21} /></span>
          <span>PDF<span className="brand-accent">Studio</span></span>
        </Link>
        <div className="nav-note"><span className="status-dot" /> Your PDF workspace</div>
      </nav>

      <section className="hero">
        <div className="eyebrow"><Sparkles size={14} /> YOUR DOCUMENT, YOUR WAY</div>
        <h1>PDF editing,<br /><span>without the hassle.</span></h1>
        <p className="hero-copy">
          Edit text, update images and work with your documents in one clean,
          easy-to-use workspace.
        </p>

        <div
          className={`upload-panel ${dragging ? "is-dragging" : ""}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            openFile(event.dataTransfer.files?.[0]);
          }}
        >
          <div className="upload-icon"><Upload size={25} /></div>
          <h2>Drop your PDF here</h2>
          <p>or choose a file from your device</p>
          <button className="primary-button" onClick={() => inputRef.current?.click()}>
            Choose PDF <ArrowRight size={17} />
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(event) => openFile(event.target.files?.[0])}
          />
          <div className="upload-meta"><ShieldCheck size={14} /> PDF files · Up to 100 MB in this starter</div>
          {error && <p className="error-message" role="alert">{error}</p>}
        </div>
        <p className="privacy-note">No account needed to try the workspace.</p>
      </section>

      <section className="tools-section">
        <div className="section-heading">
          <div><span className="section-kicker">BUILT FOR YOUR WORKFLOW</span><h2>Everything you need in one place</h2></div>
          <p>More than a PDF viewer. A workspace for your documents.</p>
        </div>
        <div className="tools-grid">
          {tools.map(({ icon: Icon, title, detail }) => (
            <article className="tool-card" key={title}>
              <span className="tool-icon"><Icon size={19} /></span>
              <h3>{title}</h3>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="footer">
        <Link className="brand footer-brand" href="/"><span className="brand-mark"><FileText size={17} /></span> PDF<span className="brand-accent">Studio</span></Link>
        <span>Built for documents. Designed for people.</span>
      </footer>
    </main>
  );
}
