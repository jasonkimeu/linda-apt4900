import { Link } from "react-router";
import { LegalPage } from "~/components/marketing/legal-page";
import { pageMeta, SITE } from "~/lib/site";

export const meta = () =>
  pageMeta(
    "Terms · Linda",
    "Terms for using the Linda website, the free Health Check and founding-school reservations.",
    "/terms",
  );

export default function Terms() {
  return (
    <LegalPage
      title="Terms"
      updated="23 October 2026"
      intro={
        <p>
          These terms cover this website, the free Health Check and
          founding-school reservations. The Linda service itself will be
          provided under a separate customer agreement.
        </p>
      }
    >
      <section>
        <h2>1. About us</h2>
        <p>
          Linda is operated by {SITE.operator}, {SITE.city}. By using this
          website you agree to these terms.
        </p>
      </section>

      <section>
        <h2>2. Not legal advice</h2>
        <p>{SITE.disclaimer}</p>
        <p>
          The Health Check is a self-assessment to help you prioritise. It is
          not an audit and does not tell you whether your school complies with
          the law. Speak to an advocate about your school's specific situation.
        </p>
      </section>

      <section>
        <h2>3. Founding-school reservations</h2>
        <ul>
          <li>
            A founding place is confirmed only when we have called you and you
            have paid a deposit by M-Pesa to the Till number we give you on that
            call.
          </li>
          <li>
            The deposit is fully refundable on request at any time before your
            setup begins. Once setup begins, it is credited against your first
            payment.
          </li>
          <li>
            Founding schools keep the price they reserved for 12 months from the
            start of their subscription.
          </li>
          <li>
            We onboard schools in the order places are confirmed. We will not
            process any school's data until our Kenyan hosting and security
            checks are in place, and we will tell you your setup date in
            advance.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Guarantees</h2>
        <p>
          The Ready-in-14 Promise and the 30-Day Worth-It Refund, as described
          on our <Link to="/#guarantee">home page</Link>, will form part of your
          customer agreement.
        </p>
      </section>

      <section>
        <h2>5. Using this website</h2>
        <p>
          Please do not misuse the website, for example by submitting false
          information, trying to break its security or sending automated
          requests to our forms. The website's text, design and software belong
          to {SITE.operator} and may not be copied without permission.
        </p>
      </section>

      <section>
        <h2>6. Liability</h2>
        <p>
          We work hard to keep this website accurate and available, but we
          provide it as it is. To the extent the law allows, we are not liable
          for losses arising from your use of the website or the Health Check.
          Nothing in these terms limits any right you have under the Consumer
          Protection Act, 2012 or any other Kenyan law that cannot be excluded.
        </p>
      </section>

      <section>
        <h2>7. Law</h2>
        <p>
          These terms are governed by the laws of Kenya, and the courts of Kenya
          have jurisdiction over any dispute.
        </p>
      </section>
    </LegalPage>
  );
}
