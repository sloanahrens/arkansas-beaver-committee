import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Donate | Arkansas Beaver Committee",
  description:
    "Support beaver conservation in Arkansas. Your donation helps us educate communities and assist landowners in coexisting with beavers.",
};

const impactLevels = [
  {
    amount: "$25",
    title: "Stream Supporter",
    description: "Provides educational materials to a classroom or community group.",
  },
  {
    amount: "$50",
    title: "Pond Partner",
    description: "Funds a landowner consultation to address beaver-related challenges.",
  },
  {
    amount: "$100",
    title: "Wetland Protector",
    description:
      "Supports installation of tree protection for 10 valuable trees.",
  },
  {
    amount: "$250",
    title: "Dam Builder",
    description: "Helps fund materials for a flow device installation.",
  },
  {
    amount: "$500",
    title: "Ecosystem Engineer",
    description:
      "Sponsors a complete flow device installation to protect a beaver wetland.",
  },
  {
    amount: "$1,000+",
    title: "Conservation Champion",
    description:
      "Major gift supporting multiple projects and expanding our outreach across Arkansas.",
  },
];

export default function DonatePage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">Support Our Work</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            Your donation helps us protect beavers and their habitats across
            Arkansas.
          </p>
        </div>
      </section>

      {/* Why Donate */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-bold text-[var(--forest-green)]">
              Why Your Support Matters
            </h2>
            <p className="mt-6 text-lg text-gray-600">
              The Arkansas Beaver Committee is a nonprofit organization dedicated
              to beaver conservation and coexistence education. We rely on
              donations from supporters like you to continue our work.
            </p>
            <p className="mt-4 text-lg text-gray-600">Your donation helps us:</p>
            <ul className="mt-6 space-y-3 text-gray-600">
              <li className="flex items-start gap-3">
                <span className="text-[var(--forest-green)] font-bold">✓</span>
                <span>
                  Provide free technical assistance to landowners dealing with
                  beaver-related challenges
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-[var(--forest-green)] font-bold">✓</span>
                <span>
                  Develop and distribute educational materials about beaver
                  ecology and coexistence
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-[var(--forest-green)] font-bold">✓</span>
                <span>
                  Fund flow device installations that protect beaver wetlands
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-[var(--forest-green)] font-bold">✓</span>
                <span>
                  Advocate for policies that support beaver conservation across
                  Arkansas
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Impact Levels */}
      <section className="py-16 bg-[var(--cream)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)] text-center">
            Your Impact
          </h2>
          <p className="mt-4 text-lg text-gray-600 text-center max-w-2xl mx-auto">
            Every gift makes a difference for beavers and the ecosystems they
            create.
          </p>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {impactLevels.map((level) => (
              <div
                key={level.amount}
                className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow"
              >
                <span className="text-3xl font-bold text-[var(--golden)]">
                  {level.amount}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-[var(--bark-brown)]">
                  {level.title}
                </h3>
                <p className="mt-2 text-gray-600 text-sm">{level.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Donate CTA */}
      <section className="py-16 bg-[var(--deep-blue)] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold">Ready to Make a Difference?</h2>
          <p className="mt-4 text-lg text-white/80 max-w-2xl mx-auto">
            The Arkansas Beaver Committee is working to establish our donation
            processing system. In the meantime, please contact us to discuss how
            you can support our work.
          </p>
          <div className="mt-8">
            <Link
              href="/contact"
              className="inline-block rounded-full bg-[var(--golden)] px-8 py-4 text-lg font-semibold text-[var(--bark-brown)] hover:bg-[var(--golden-dark)] transition-colors"
            >
              Contact Us to Donate
            </Link>
          </div>
          <p className="mt-6 text-sm text-white/60">
            The Arkansas Beaver Committee is a registered 501(c)(3) nonprofit
            organization. Your donation may be tax-deductible.
          </p>
        </div>
      </section>

      {/* Other Ways to Help */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)] text-center">
            Other Ways to Help
          </h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            <div className="text-center">
              <span className="text-4xl">📣</span>
              <h3 className="mt-4 text-lg font-semibold text-[var(--bark-brown)]">
                Spread the Word
              </h3>
              <p className="mt-2 text-gray-600">
                Share our mission with friends, family, and colleagues. Follow us
                on social media.
              </p>
            </div>
            <div className="text-center">
              <span className="text-4xl">🙋</span>
              <h3 className="mt-4 text-lg font-semibold text-[var(--bark-brown)]">
                Volunteer
              </h3>
              <p className="mt-2 text-gray-600">
                Donate your time and skills to help with education, outreach, or
                field work.
              </p>
            </div>
            <div className="text-center">
              <span className="text-4xl">🤝</span>
              <h3 className="mt-4 text-lg font-semibold text-[var(--bark-brown)]">
                Partner
              </h3>
              <p className="mt-2 text-gray-600">
                Organizations can partner with us on beaver conservation projects.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
