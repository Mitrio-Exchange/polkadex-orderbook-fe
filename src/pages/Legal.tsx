import { SHELL } from "@/copy/shell";
import { Link } from "react-router-dom";
import { RiInformationLine } from "@remixicon/react";

import { Page, PageTitle } from "./_shared";
import { Card } from "@/ui";
import { LEGAL, type LegalDoc } from "@/lib/routes/legal";
import {
  LEGAL_DOCS,
  LEGAL_INTERIM,
  LEGAL_UPDATED,
  INTERIM_NOTICE,
  type LegalDocument,
} from "@/config/legal";

/**
 * The legal pages.
 *
 * ONE COMPONENT, TWO DOCUMENTS, ONE SOURCE. Terms and privacy have identical
 * furniture, so they share it - the drift between a desktop and a mobile Help
 * menu (learnings 5.9) is the same failure two nearly-identical page components
 * would eventually produce here.
 *
 * EACH PAGE CARRIES ITS OWN WAY BACK. They do render inside AppShell, so the
 * normal nav is present - but these are also the routes that stay open during
 * maintenance, when every other link leads to the maintenance notice. A page
 * whose only exit is a nav that has stopped working is a dead end (learnings
 * 5.1), so each document links to its sibling and back to the exchange.
 *
 * The content lives in `config/legal.ts` because it is copy, not markup, and
 * because the privacy text makes factual claims about this codebase that have
 * to be changed in the same commit as the behaviour they describe.
 */
export function Legal() {
  return (
    <Page className="max-w-2xl">
      <PageTitle
        title="Legal"
        subtitle={`Last updated ${LEGAL_UPDATED}.`}
      />
      <InterimBanner />
      <div className="flex flex-col gap-3">
        {(Object.keys(LEGAL_DOCS) as LegalDoc[]).map((key) => (
          <Link key={key} to={LEGAL[key]}>
            <Card className="p-5 hover:border-accent transition">
              <div className="font-semibold text-sm">{LEGAL_DOCS[key].title}</div>
              <p className="text-sm text-muted mt-1">{LEGAL_DOCS[key].summary}</p>
            </Card>
          </Link>
        ))}
      </div>
    </Page>
  );
}

export function Terms() {
  return <LegalPage doc={LEGAL_DOCS.terms} other="privacy" />;
}

export function Privacy() {
  return <LegalPage doc={LEGAL_DOCS.privacy} other="terms" />;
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

function LegalPage({ doc, other }: { doc: LegalDocument; other: LegalDoc }) {
  return (
    <Page className="max-w-2xl">
      <PageTitle title={doc.title} subtitle={`Last updated ${LEGAL_UPDATED}.`} />
      <InterimBanner />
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
      </Card>
      {/* Both ways out, on every legal page. These routes survive maintenance,
          when much of the rest of the app does not. */}
      <div className="flex gap-4 mt-4 text-xs">
        <Link to={LEGAL[other]} className="text-accent-2 hover:underline">
          {LEGAL_DOCS[other].title}
        </Link>
        <Link to="/markets" className="text-muted hover:text-text hover:underline">
          {SHELL.backToMarkets}
        </Link>
      </div>
    </Page>
  );
}
