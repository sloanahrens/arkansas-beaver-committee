import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Us | Arkansas Beaver Committee",
  description:
    "Learn about the Arkansas Beaver Committee's mission to promote beaver conservation and help landowners coexist with beavers.",
};

export default function AboutPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">About Us</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            Working to restore ecological balance across Arkansas through beaver
            conservation and coexistence.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-bold text-[var(--forest-green)]">
              Our Mission
            </h2>
            <p className="mt-6 text-lg text-gray-600">
              The Arkansas Beaver Committee is dedicated to promoting the
              conservation of beavers and their habitats across the Natural State.
              We believe that beavers are essential partners in restoring healthy
              waterways, and that humans and beavers can successfully coexist with
              the right knowledge and tools.
            </p>
            <p className="mt-4 text-lg text-gray-600">
              Our work focuses on three key areas:
            </p>
            <ul className="mt-6 space-y-4">
              <li className="flex gap-4">
                <span className="text-2xl">🎓</span>
                <div>
                  <strong className="text-[var(--bark-brown)]">Education</strong>
                  <p className="text-gray-600">
                    Helping Arkansans understand the ecological importance of beavers
                    and the benefits they provide to our waterways and communities.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="text-2xl">🤝</span>
                <div>
                  <strong className="text-[var(--bark-brown)]">Assistance</strong>
                  <p className="text-gray-600">
                    Providing technical support and resources to landowners,
                    municipalities, and agencies dealing with beaver-related
                    challenges.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="text-2xl">📢</span>
                <div>
                  <strong className="text-[var(--bark-brown)]">Advocacy</strong>
                  <p className="text-gray-600">
                    Promoting policies and practices that support beaver conservation
                    and coexistence across Arkansas.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Vision */}
      <section className="py-16 bg-[var(--cream)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-[var(--forest-green)]">
              Our Vision
            </h2>
            <p className="mt-6 text-xl text-gray-700 leading-relaxed">
              We envision an Arkansas where beavers thrive in healthy, connected
              waterways—where their dam-building activities are recognized as
              valuable ecosystem services, and where communities embrace these
              remarkable animals as partners in creating resilient landscapes.
            </p>
          </div>
        </div>
      </section>

      {/* Why Arkansas */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)]">
            Why Arkansas?
          </h2>
          <div className="mt-8 grid md:grid-cols-2 gap-8">
            <div>
              <p className="text-lg text-gray-600">
                Arkansas is blessed with abundant waterways—from the Buffalo
                National River to countless streams, creeks, and bayous across the
                state. These waterways have historically been shaped by beavers,
                and many could benefit tremendously from their return.
              </p>
              <p className="mt-4 text-lg text-gray-600">
                As our state faces increasing challenges from drought, flooding,
                and water quality issues, beavers offer a natural, cost-effective
                solution. Their ponds store water, filter pollutants, and create
                habitat—all for free.
              </p>
            </div>
            <div className="bg-[var(--teal)] text-white rounded-2xl p-8">
              <h3 className="text-xl font-semibold">Did You Know?</h3>
              <ul className="mt-4 space-y-3">
                <li>
                  Arkansas has over 9,700 miles of streams and rivers
                </li>
                <li>
                  Beaver wetlands can store up to 1 million gallons of water per acre
                </li>
                <li>
                  A single beaver family maintains 2-10 acres of wetland habitat
                </li>
                <li>
                  Beaver ponds support 80% more wildlife species than streams
                  without beavers
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Get Involved */}
      <section className="py-16 bg-[var(--deep-blue)] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold">Join Our Effort</h2>
          <p className="mt-4 text-lg text-white/80 max-w-2xl mx-auto">
            Whether you want to volunteer, make a donation, or simply learn more,
            we&apos;d love to hear from you.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/contact"
              className="rounded-full bg-[var(--golden)] px-8 py-4 text-lg font-semibold text-[var(--bark-brown)] hover:bg-[var(--golden-dark)] transition-colors"
            >
              Contact Us
            </Link>
            <Link
              href="/donate"
              className="rounded-full bg-white/10 px-8 py-4 text-lg font-semibold text-white border-2 border-white/30 hover:bg-white/20 transition-colors"
            >
              Support Our Work
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
