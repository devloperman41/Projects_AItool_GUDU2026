import { ArrowLeft } from 'lucide-react';
import { Logo } from './Logo';
import type { PublicPage } from '../lib/types';

interface LegalPageProps {
  page: 'terms' | 'privacy' | 'refunds';
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: () => void;
}

const META = {
  terms: {
    title: 'Terms & Conditions',
    updated: 'Effective December 24, 2026',
    summary:
      'Please read these terms carefully before using Taskora (taskora.in). By creating an account or subscribing to a paid plan, you agree to these terms.',
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective December 24, 2026',
    summary:
      'How Taskora (taskora.in) collects, stores, protects, and deletes your account data, time logs, and payment metadata.',
  },
  refunds: {
    title: 'Cancellation & Refund Policy',
    updated: 'Effective December 24, 2026',
    summary:
      'Clear cancellation terms and Razorpay refund timelines for paid subscriptions on taskora.in.',
  },
};

export function LegalPage({ page, onNavigate, onOpenAuth }: LegalPageProps) {
  const info = META[page];

  return (
    <div className="min-h-screen bg-white text-[#14161D] flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6E7EE]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="cursor-pointer whitespace-nowrap shrink-0 flex items-center"
            aria-label="Taskora Home"
          >
            <Logo size="md" />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#525766]">
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className={`hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'terms' ? 'text-[#14161D] underline underline-offset-8 decoration-[#5B3FF6] decoration-2' : ''
              }`}
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className={`hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'privacy' ? 'text-[#14161D] underline underline-offset-8 decoration-[#5B3FF6] decoration-2' : ''
              }`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('refunds')}
              className={`hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'refunds' ? 'text-[#14161D] underline underline-offset-8 decoration-[#5B3FF6] decoration-2' : ''
              }`}
            >
              Refunds
            </button>
          </nav>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open workspace
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-12 md:py-16">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm text-[#525766] hover:text-[#14161D] mb-8 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to taskora.in
        </button>

        <p className="text-xs font-medium text-[#6E7485] mb-3">
          Legal · {info.updated}
        </p>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#14161D] mb-4">
          {info.title}
        </h1>
        <p className="text-base text-[#525766] leading-relaxed pb-8 border-b border-[#E6E7EE]">
          {info.summary}
        </p>

        {page === 'terms' && (
          <div className="prose-like space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Acceptance of Terms</h2>
              <p>
                Taskora (accessible at <strong>taskora.in</strong>) provides a web-based focus timer, time-tracking,
                Focus Debt tracking, and freelancer earnings workspace. By registering for an account or using the
                service, you agree to be bound by these Terms &amp; Conditions.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. Accounts &amp; Security</h2>
              <p>
                You may sign in using Google Sign-In or email and password authentication powered by Firebase
                Authentication. You are responsible for safeguarding your login credentials and for all activity
                recorded under your account. Email/password accounts must verify their email address before saving
                workspace records.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Subscriptions &amp; Razorpay Billing</h2>
              <p>
                Taskora offers a Free tier and paid Pro subscriptions priced in Indian Rupees (INR), inclusive of
                applicable descriptions shown at checkout. Paid subscriptions and one-time plan renewals on{' '}
                <strong>taskora.in</strong> are processed securely through <strong>Razorpay</strong>, which supports
                UPI, debit/credit cards, and netbanking. Taskora does not store your full card number, CVV, or bank
                passwords on its servers.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. Your Data &amp; Acceptable Use</h2>
              <p>
                You retain full ownership of all projects, time logs, notes, and billing figures you enter in Taskora.
                You agree not to misuse the platform, probe or bypass security controls, attempt unauthorized access to
                other users&apos; records, or use Taskora for unlawful activity.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">5. Earnings &amp; Tax Disclaimer</h2>
              <p>
                Billable earnings, hourly rates, and project totals calculated inside Taskora are productivity
                estimates to assist freelancers and independent consultants. They do not constitute formal accounting,
                tax, or GST filing advice. Please verify final client invoices with your accountant.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">6. Governing Law &amp; Contact</h2>
              <p>
                These terms are governed by the laws of India. Any questions regarding these Terms &amp; Conditions may
                be directed to <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">support@taskora.in</a>.
              </p>
            </section>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Information We Collect</h2>
              <p>
                When you use Taskora (<strong>taskora.in</strong>), we collect only the information required to run
                your workspace:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-[#525766]">
                <li>Account identifiers: name, email address, and authentication provider metadata via Firebase Auth.</li>
                <li>Workspace data: projects, hourly rates, currency preference (default INR), Focus Debt balances, timer state, and time-entry logs.</li>
                <li>Payment metadata: when subscribing to paid plans via Razorpay, we receive transaction references, payment status, and billing cycle dates—never raw card details.</li>
              </ul>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. Storage &amp; Access Isolation</h2>
              <p>
                Your workspace records are stored in Google Cloud Firestore scoped strictly to your authenticated user
                ID. Security rules prevent other users from reading, listing, or modifying your personal profile, email,
                projects, or time entries.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Local Browser Storage</h2>
              <p>
                Taskora mirrors your active timer timestamps in browser <code>localStorage</code> so your countdown
                resumes accurately after a tab reload or temporary connection drop. We do not use invasive third-party
                advertising trackers.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. Payment Processing by Razorpay</h2>
              <p>
                All subscription payments on <strong>taskora.in</strong> are handled by <strong>Razorpay</strong> in
                compliance with PCI-DSS and applicable Reserve Bank of India payment regulations. Please review
                Razorpay&apos;s privacy notice for details on how payment credentials are processed during checkout.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">5. Export &amp; Account Deletion</h2>
              <p>
                You can export your complete time-tracking history as CSV or JSON directly from the workspace settings
                at any time. To request permanent deletion of your account and associated records, email{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">support@taskora.in</a>{' '}
                from your registered address.
              </p>
            </section>
          </div>
        )}

        {page === 'refunds' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Free Plan &amp; Subscription Cancellations</h2>
              <p>
                Taskora&apos;s core workspace is free to use. If you upgrade to a paid Pro subscription on{' '}
                <strong>taskora.in</strong>, you may cancel your subscription at any time before the next renewal
                date. After cancellation, you retain Pro access through the end of your current paid billing period, and
                your account will not be charged again.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. 7-Day Refund Eligibility</h2>
              <p>
                First-time paid subscribers on <strong>taskora.in</strong> are eligible for a full refund if requested
                within <strong>7 calendar days</strong> of the initial charge. Duplicate or accidental charges caused by
                network interruptions during checkout are refunded in full upon verification.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Razorpay Refund Processing Timeline</h2>
              <p>
                All refunds for payments made via <strong>Razorpay</strong> (UPI, credit/debit cards, netbanking, or
                wallets) are initiated directly through Razorpay to the <strong>original payment method</strong> used at
                purchase. Once approved, Razorpay typically completes settlement within{' '}
                <strong>5 to 7 business days</strong>, depending on your bank or UPI provider.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. How to Request a Cancellation or Refund</h2>
              <p>
                Send an email to{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">support@taskora.in</a>{' '}
                with your registered Taskora email address and your Razorpay Payment ID (format{' '}
                <code className="font-mono text-xs bg-[#F2F2F6] px-1.5 py-0.5 rounded">pay_...</code>). We respond
                within 2 business days and share your Razorpay refund reference ID once initiated.
              </p>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6E7485]">
          <div className="flex items-center gap-3">
            <span>© 2026 Taskora · taskora.in</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#14161D] cursor-pointer">
              Terms &amp; Conditions
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#14161D] cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigate('refunds')} className="hover:text-[#14161D] cursor-pointer">
              Cancellation &amp; Refund
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
