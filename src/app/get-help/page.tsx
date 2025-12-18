import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Get Help With Beavers | Arkansas Beaver Committee",
  description:
    "Resources and assistance for Arkansas landowners dealing with beaver-related challenges. Learn about humane solutions for coexisting with beavers.",
};

export default function GetHelpPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">Get Help With Beavers</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            Practical solutions for living alongside beavers while protecting your
            property.
          </p>
        </div>
      </section>

      {/* Intro */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-lg text-gray-600">
              Beavers sometimes create challenges for landowners by flooding roads,
              damaging trees, or blocking culverts. The good news is that there are
              proven, humane solutions that allow beavers to stay while addressing
              these concerns. The Arkansas Beaver Committee can help you find the
              right approach for your situation.
            </p>
          </div>
        </div>
      </section>

      {/* Common Issues */}
      <section className="py-16 bg-[var(--cream)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)]">
            Common Beaver Challenges
          </h2>

          <div className="mt-12 space-y-12">
            {/* Flooding */}
            <div
              id="flow-devices"
              className="bg-white rounded-2xl p-8 shadow-sm scroll-mt-24"
            >
              <div className="flex items-start gap-4">
                <span className="text-4xl">🌊</span>
                <div>
                  <h3 className="text-2xl font-semibold text-[var(--bark-brown)]">
                    Flooding & Water Levels
                  </h3>
                  <p className="mt-4 text-gray-600">
                    Beaver dams can raise water levels and flood roads, fields, or
                    structures. Rather than removing the dam (which beavers will
                    quickly rebuild), flow devices offer a permanent solution.
                  </p>
                  <div className="mt-6 bg-[var(--cream)] rounded-xl p-6">
                    <h4 className="font-semibold text-[var(--forest-green)]">
                      Solution: Pond Levelers
                    </h4>
                    <p className="mt-2 text-gray-600">
                      Pond levelers (also called beaver deceivers or pipe systems) are
                      pipes installed through beaver dams that maintain water at a
                      desired level. Beavers don&apos;t detect the water loss because
                      the intake is placed away from the dam. These devices:
                    </p>
                    <ul className="mt-4 space-y-2 text-gray-600">
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Allow you to control water levels precisely
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Are a one-time installation with minimal maintenance
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Let beavers stay, providing ongoing ecosystem benefits
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Cost less than repeated dam removal over time
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Culverts */}
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="flex items-start gap-4">
                <span className="text-4xl">🚧</span>
                <div>
                  <h3 className="text-2xl font-semibold text-[var(--bark-brown)]">
                    Culvert Blockages
                  </h3>
                  <p className="mt-4 text-gray-600">
                    Beavers are attracted to the sound of running water and often
                    dam culverts, which can flood roads and cause expensive damage.
                  </p>
                  <div className="mt-6 bg-[var(--cream)] rounded-xl p-6">
                    <h4 className="font-semibold text-[var(--forest-green)]">
                      Solution: Culvert Protectors
                    </h4>
                    <p className="mt-2 text-gray-600">
                      Culvert protective fences are trapezoidal or cylindrical
                      fences installed around culvert intakes. They prevent beavers
                      from accessing the culvert while allowing water and fish to
                      pass freely. Benefits include:
                    </p>
                    <ul className="mt-4 space-y-2 text-gray-600">
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Prevent road flooding and washouts
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Require little ongoing maintenance
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        More cost-effective than repeated clearing
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Tree Damage */}
            <div
              id="tree-protection"
              className="bg-white rounded-2xl p-8 shadow-sm scroll-mt-24"
            >
              <div className="flex items-start gap-4">
                <span className="text-4xl">🌳</span>
                <div>
                  <h3 className="text-2xl font-semibold text-[var(--bark-brown)]">
                    Tree Damage
                  </h3>
                  <p className="mt-4 text-gray-600">
                    Beavers cut trees for food and building materials. While this
                    benefits ecosystems overall, it can be a concern when valuable
                    ornamental or timber trees are targeted.
                  </p>
                  <div className="mt-6 bg-[var(--cream)] rounded-xl p-6">
                    <h4 className="font-semibold text-[var(--forest-green)]">
                      Solution: Tree Protection
                    </h4>
                    <p className="mt-2 text-gray-600">
                      Individual trees can be protected with wire mesh or hardware
                      cloth wrapped around the trunk. For larger areas, fencing can
                      exclude beavers from specific zones.
                    </p>
                    <ul className="mt-4 space-y-2 text-gray-600">
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Wrap trunks with 2x4&quot; welded wire mesh, 3-4 feet high
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Leave a few inches between mesh and bark
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Paint trunks with sand-textite paint as a deterrent
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-[var(--forest-green)]">✓</span>
                        Focus protection on valuable trees near water
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Technical Assistance */}
      <section id="technical" className="py-16 bg-white scroll-mt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="bg-[var(--deep-blue)] text-white rounded-2xl p-8 md:p-12">
            <h2 className="text-3xl font-bold">Need Personalized Help?</h2>
            <p className="mt-4 text-lg text-white/80 max-w-2xl">
              The Arkansas Beaver Committee offers free technical assistance to
              landowners dealing with beaver-related challenges. We can:
            </p>
            <ul className="mt-6 space-y-3 text-white/90">
              <li className="flex items-start gap-3">
                <span>•</span>
                <span>Assess your specific situation</span>
              </li>
              <li className="flex items-start gap-3">
                <span>•</span>
                <span>Recommend appropriate solutions</span>
              </li>
              <li className="flex items-start gap-3">
                <span>•</span>
                <span>Provide guidance on flow device installation</span>
              </li>
              <li className="flex items-start gap-3">
                <span>•</span>
                <span>Connect you with experienced installers</span>
              </li>
            </ul>
            <Link
              href="/contact"
              className="mt-8 inline-block rounded-full bg-[var(--golden)] px-8 py-4 text-lg font-semibold text-[var(--bark-brown)] hover:bg-[var(--golden-dark)] transition-colors"
            >
              Request Assistance
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
