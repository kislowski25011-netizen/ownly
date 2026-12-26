import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Your data",
  description: "What OWNLY AI stores, why, where and for how long.",
  alternates: { canonical: "/privacy" },
};

const Part = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-8 border-t py-8">
    <h2 className="text-xl">{title}</h2>
    <div className="mt-3 grid gap-3 text-muted [&_strong]:font-medium [&_strong]:text-ink [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-1.5 [&_ul]:pl-5">
      {children}
    </div>
  </section>
);

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 sm:py-20">
      <h1 className="text-[2.25rem] leading-tight tracking-[-0.025em]">What happens with your data</h1>
      <p className="mt-4 text-lg text-muted">
        This page describes how the software works today. It is a draft and not yet a complete privacy notice: the
        operator&apos;s details, the legal bases and the provider contracts still have to be added and reviewed by a
        lawyer before public launch.
      </p>
      <div className="mt-10">
        <Part title="What is stored">
          <ul>
            <li>
              <strong>Account:</strong> email address, a protected form of your password, first name if you give it,
              country, currency and time zone.
            </li>
            <li>
              <strong>Purchases:</strong> shops, products, prices, order and tracking numbers, returns, refunds,
              warranties, budgets and your notes.
            </li>
            <li>
              <strong>Files:</strong> the invoices and documents you upload.
            </li>
            <li>
              <strong>Conversations:</strong> your questions to the assistant and its answers, until you delete them.
            </li>
            <li>
              <strong>Security records:</strong> when an order, return or document was deleted, without its content.
            </li>
          </ul>
          <p>
            Purchases can reveal sensitive things, for example about health or religion. Leave out anything you do not
            want to store.
          </p>
        </Part>
        <Part title="What it is used for">
          <p>
            To show you your own purchases, work out deadlines, add up spending and answer your questions. It is not
            sold, not used for advertising and not shared with shops. There are no analytics or advertising cookies. The
            only cookies keep you logged in.
          </p>
        </Part>
        <Part id="ai" title="What the AI receives">
          <p>Nothing until you allow it in Settings, and nothing if the server has no AI connection. After that:</p>
          <ul>
            <li>
              <strong>When you ask a question:</strong> the question, the last messages of that conversation, your
              country and currency, and the records the answer needs. Not your name, email address or files.
            </li>
            <li>
              <strong>When you ask to have a document read:</strong> that one file.
            </li>
          </ul>
          <p>
            The provider is Anthropic in the United States. For the model used by default, Anthropic keeps requests for
            up to 30 days and does not train on them without permission. You can switch AI off at any time.
          </p>
        </Part>
        <Part title="How long">
          <p>
            Until you delete it. Deleting an order, document or conversation removes it from the live system at once.
            Deleting your account removes everything that belongs to it. Copies in database backups disappear when those
            backups expire.
          </p>
        </Part>
        <Part title="What you can do yourself">
          <ul>
            <li>See and correct every record in the app.</li>
            <li>Download your records in Settings.</li>
            <li>Withdraw AI permission in Settings.</li>
            <li>Delete your account in Settings.</li>
          </ul>
        </Part>
      </div>
    </div>
  );
}
