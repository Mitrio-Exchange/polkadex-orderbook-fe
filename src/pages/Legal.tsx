import { HELP } from "@/copy/help";
import { LEGAL_COPY } from "@/copy/legal";
import { HELP_PATH } from "@/lib/routes/appPaths";
import { SHELL } from "@/copy/shell";
import { Link } from "react-router-dom";
import { RiInformationLine } from "@remixicon/react";

import type { PropsWithChildren } from "react";
import { Card } from "@/ui";
import { LEGAL, type LegalDoc } from "@/lib/routes/legal";
import {
  LEGAL_DOCS,
  SANCTIONS_REFERENCES,
  LEGAL_INTERIM,
  LEGAL_UPDATED,
  INTERIM_NOTICE,
} from "@/config/legal";

// Public references can render before any wallet or network provider has loaded.
function LegalLayout({ title, children }: PropsWithChildren<{ title: string }>) {
  return <article className="mx-auto w-full max-w-2xl px-4 py-6">
    <h1 className="text-xl font-bold">{title}</h1>
    <p className="mb-5 mt-1 text-sm text-muted">{LEGAL_COPY.updated(LEGAL_UPDATED)}</p>
    <InterimBanner />
    {children}
  </article>;
}

export function Legal() {
  return (
    <LegalLayout title={LEGAL_COPY.title}>
      <div className="flex flex-col gap-3">
        {(Object.keys(LEGAL_DOCS) as LegalDoc[]).map((key) => (
          <Link key={key} to={LEGAL[key]} className="rounded-xl trade-focus">
            <Card className="p-5 hover:border-accent transition">
              <div className="font-semibold text-sm text-text underline">{LEGAL_DOCS[key].title}</div>
              <p className="text-sm text-muted mt-1">{LEGAL_DOCS[key].summary}</p>
            </Card>
          </Link>
        ))}
      </div>
    </LegalLayout>
  );
}

export function Terms() {
  return <LegalPage name="terms" />;
}

export function Privacy() {
  return <LegalPage name="privacy" />;
}

export function Risks() {
  return <LegalPage name="risks" />;
}

/**
 * The interim warning.
 *
 * Rendered above the content, not below it, and not dismissible. A reader who
 * needs to know this text is provisional needs to know it BEFORE they read it,
 * and a notice you can close is a notice half the readers will not have seen.
 */
function InterimBanner() {
  if (!LEGAL_INTERIM) return null;
  return (
    <Card className="p-4 mb-4 flex gap-3 items-start">
      <RiInformationLine className="w-4 h-4 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <p className="text-xs text-muted leading-relaxed">{INTERIM_NOTICE}</p>
    </Card>
  );
}

const linkStyle = "text-text underline trade-focus";

function LegalPage({ name }: { name: LegalDoc }) {
  const doc = LEGAL_DOCS[name];
  return (
    <LegalLayout title={doc.title}>
      <Card className="p-6 flex flex-col gap-6">
        <p className="text-sm text-muted">{doc.summary}</p>
        {doc.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-2">
            <h2 className="text-sm font-bold">{section.heading}</h2>
            {section.body.map((paragraph, i) => (
              <p key={i} className="text-sm text-muted leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        {name === "terms" && <div className="flex flex-wrap gap-4 text-sm">
          {SANCTIONS_REFERENCES.map(({ title, href }) => (
            <a key={href} href={href} target="_blank" rel="noopener noreferrer" className={linkStyle}>{title}</a>
          ))}
        </div>}
      </Card>
      <div className="flex flex-wrap gap-4 mt-4 text-xs">
        {(Object.keys(LEGAL_DOCS) as LegalDoc[]).filter(key => key !== name).map(key => (
          <Link key={key} to={LEGAL[key]} className={linkStyle}>
            {LEGAL_DOCS[key].title}
          </Link>
        ))}
        <Link to={HELP_PATH} className={linkStyle}>{HELP.title}</Link>
        <Link to="/markets" className={linkStyle}>
          {SHELL.backToMarkets}
        </Link>
      </div>
    </LegalLayout>
  );
}
