import { Link } from "react-router";
import { LegalPage } from "~/components/marketing/legal-page";
import { pageMeta, SITE } from "~/lib/site";

export const meta = () =>
  pageMeta(
    "Privacy notice · Linda",
    "How Linda handles the personal data you share through this website: what we collect, why, who receives it, how long we keep it and your rights.",
    "/privacy",
  );

/**
 * Website privacy notice (Data Protection Act 2019, s. 29). Bump
 * PRIVACY_NOTICE_VERSION in convex/lib/leads.ts whenever this text changes.
 */
export default function Privacy() {
  return (
    <LegalPage
      title="Privacy notice"
      updated="23 October 2026"
      intro={
        <p>
          This notice explains how Linda handles personal data shared through
          this website. Linda helps schools protect children's data, so we hold
          ourselves to the same standard.
        </p>
      }
    >
      <section>
        <h2>1. Who we are</h2>
        <p>
          Linda is operated by {SITE.operator}, {SITE.city} (“we”, “us”). For
          personal data collected through this website, we are the data
          controller under the Data Protection Act, 2019. To contact us about
          your data, use our <Link to="/start/question">contact form</Link>.
        </p>
      </section>

      <section>
        <h2>2. What we collect</h2>
        <ul>
          <li>
            <strong>The Health Check.</strong> Your answers are scored in your
            browser. They are not sent to us unless you choose to book a
            walkthrough from your results.
          </li>
          <li>
            <strong>Forms.</strong> When you send a form we collect your name,
            your school's name and your phone number, and, if you give them,
            your email address, the number of learners, the plan you are
            interested in, your message and your Health Check answers and score.
            We also record whether you agreed to receive tips, the version of
            this notice you saw, and when you sent the form.
          </li>
          <li>
            <strong>Technical data.</strong> Our hosting provider processes
            technical data such as IP addresses to deliver and protect the
            website. When you send a form, Cloudflare Turnstile checks signals
            from your browser to confirm a person sent it. We do not use
            analytics, advertising or tracking cookies.
          </li>
        </ul>
        <p>
          Your name, your school's name and your phone number are needed so we
          can reply; everything else is optional. No law requires you to give us
          this data, but without those three details we cannot respond. Please
          do not send us information about learners or other people through
          these forms.
        </p>
      </section>

      <section>
        <h2>3. Why we use it, and our legal basis</h2>
        <ul>
          <li>
            To reply to you, arrange a walkthrough or reserve a founding place:
            our legitimate interest in answering a request you made to us (Data
            Protection Act, 2019, s. 30(1)(b)(vii)).
          </li>
          <li>
            To send you occasional data protection tips: only if you ticked the
            box, on the basis of your express consent (s. 30(1)(a) and s. 37).
            You can withdraw consent at any time by asking us; this does not
            affect anything sent before.
          </li>
          <li>
            To keep the website secure and prevent abuse of our forms: our
            legitimate interest in protecting the service.
          </li>
        </ul>
        <p>
          We make no decisions about you by automated means alone, and we never
          sell your data.
        </p>
      </section>

      <section>
        <h2>4. Who receives it</h2>
        <p>Only the Linda team, and these service providers acting for us:</p>
        <ul>
          <li>
            <strong>Convex</strong> (database hosting, United States), which
            stores form submissions.
          </li>
          <li>
            <strong>Cloudflare</strong> (website delivery and security, global
            network), which serves this website and runs the Turnstile check on
            our forms.
          </li>
        </ul>
        <p>
          These transfers outside Kenya are necessary to handle the request you
          made to us (s. 48(c)), and each provider is bound by contractual data
          protection and security commitments. This applies to website enquiries
          only. School data inside the Linda app will be processed in Kenya.
        </p>
      </section>

      <section>
        <h2>5. How long we keep it</h2>
        <p>
          We delete form submissions 12 months after we receive them, unless
          your school becomes a customer, in which case our customer privacy
          terms apply. If you withdraw consent to tips, we stop sending them
          straight away.
        </p>
      </section>

      <section>
        <h2>6. Your rights</h2>
        <p>Under the Data Protection Act, 2019 you have the right to:</p>
        <ul>
          <li>be informed of how your data is used;</li>
          <li>access the personal data we hold about you;</li>
          <li>object to all or part of our processing;</li>
          <li>have false or misleading data corrected or deleted;</li>
          <li>ask us to delete your data altogether;</li>
          <li>withdraw your consent at any time.</li>
        </ul>
        <p>
          We respond to access requests within 7 days, as the regulations
          require. If you are unhappy with how we handle your data, you can
          complain to the Office of the Data Protection Commissioner at{" "}
          <a href="https://www.odpc.go.ke" rel="noreferrer" target="_blank">
            odpc.go.ke
          </a>
          .
        </p>
      </section>

      <section>
        <h2>7. Security</h2>
        <p>
          This website is served only over encrypted connections, with a strict
          content security policy, and access to submissions is limited to the
          Linda team.
        </p>
      </section>

      <section>
        <h2>8. Changes</h2>
        <p>
          We will post any change here and update the date above. If a change
          affects how we use data you have already given us, we will tell you
          first.
        </p>
      </section>
    </LegalPage>
  );
}
