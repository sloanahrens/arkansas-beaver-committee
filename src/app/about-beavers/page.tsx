import { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Beavers | Arkansas Beaver Committee",
  description:
    "Learn why beavers are essential ecosystem engineers and how they benefit Arkansas's waterways, wildlife, and communities.",
};

export default function AboutBeaversPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">About Beavers</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            North America&apos;s largest rodent is also one of its most important
            ecosystem engineers.
          </p>
        </div>
      </section>

      {/* Content */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="prose prose-lg max-w-none">
            <div className="grid md:grid-cols-2 gap-12">
              <div>
                <h2 className="text-2xl font-bold text-[var(--forest-green)]" id="ecology">
                  Nature&apos;s Engineers
                </h2>
                <p className="mt-4 text-gray-600">
                  Beavers (Castor canadensis) are remarkable animals that actively
                  modify their environment in ways that benefit countless other
                  species. By building dams, beavers create ponds and wetlands that
                  serve as habitat for fish, amphibians, waterfowl, and mammals.
                </p>
                <p className="mt-4 text-gray-600">
                  Before European colonization, an estimated 60-400 million beavers
                  lived across North America, shaping the continent&apos;s waterways.
                  Their activities created vast wetland ecosystems that stored water,
                  filtered pollutants, and supported incredible biodiversity.
                </p>
                <p className="mt-4 text-gray-600">
                  Though beaver populations declined dramatically due to the fur
                  trade, they have made a remarkable comeback and continue to play
                  a vital role in Arkansas&apos;s ecosystems.
                </p>
              </div>

              <div>
                <h2 className="text-2xl font-bold text-[var(--forest-green)]">
                  Beaver Facts
                </h2>
                <ul className="mt-4 space-y-4">
                  <li className="flex gap-3">
                    <span className="text-2xl">📏</span>
                    <div>
                      <strong className="text-[var(--bark-brown)]">Size</strong>
                      <p className="text-gray-600">
                        Adult beavers weigh 35-65 pounds and can be over 3 feet long,
                        plus a 12-inch tail.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-2xl">🏠</span>
                    <div>
                      <strong className="text-[var(--bark-brown)]">Lodges</strong>
                      <p className="text-gray-600">
                        Beaver lodges are dome-shaped structures with underwater
                        entrances, providing protection from predators.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-2xl">👨‍👩‍👧‍👦</span>
                    <div>
                      <strong className="text-[var(--bark-brown)]">Family Life</strong>
                      <p className="text-gray-600">
                        Beavers are monogamous and live in family groups. Young beavers
                        typically stay with their parents for two years.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-2xl">🌙</span>
                    <div>
                      <strong className="text-[var(--bark-brown)]">Activity</strong>
                      <p className="text-gray-600">
                        Beavers are primarily nocturnal, doing most of their building
                        and foraging at night.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="text-2xl">🌿</span>
                    <div>
                      <strong className="text-[var(--bark-brown)]">Diet</strong>
                      <p className="text-gray-600">
                        Beavers are herbivores, eating bark, leaves, and aquatic plants.
                        They store branches underwater for winter food.
                      </p>
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ecosystem Benefits */}
      <section className="py-16 bg-[var(--cream)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)] text-center">
            Ecosystem Benefits
          </h2>
          <p className="mt-4 text-lg text-gray-600 text-center max-w-3xl mx-auto">
            Beaver-created wetlands provide services worth billions of dollars annually,
            including water purification, flood control, and carbon storage.
          </p>

          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: "Biodiversity Hotspots",
                description:
                  "Beaver ponds support 80% more species than comparable streams without beavers, including rare and endangered species.",
              },
              {
                title: "Water Storage",
                description:
                  "A single beaver pond can store millions of gallons of water, releasing it slowly during dry periods.",
              },
              {
                title: "Salmon Recovery",
                description:
                  "Beaver ponds provide critical rearing habitat for juvenile salmon and other native fish species.",
              },
              {
                title: "Wetland Creation",
                description:
                  "Beavers create wetlands 10-100 times more cost-effectively than human engineering projects.",
              },
              {
                title: "Climate Resilience",
                description:
                  "Beaver wetlands buffer against both floods and droughts, helping communities adapt to climate change.",
              },
              {
                title: "Natural Water Treatment",
                description:
                  "Beaver ponds remove up to 45% of nitrogen from agricultural runoff, improving downstream water quality.",
              },
            ].map((benefit) => (
              <div
                key={benefit.title}
                className="bg-white rounded-xl p-6 shadow-sm"
              >
                <h3 className="text-lg font-semibold text-[var(--bark-brown)]">
                  {benefit.title}
                </h3>
                <p className="mt-2 text-gray-600">{benefit.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quote */}
      <section className="py-16 bg-[var(--teal)] text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
          <blockquote className="text-2xl font-medium italic">
            &quot;Beaver wetlands are our coral reefs, our rainforests. They are
            among the most biologically productive ecosystems on Earth.&quot;
          </blockquote>
          <p className="mt-4 text-white/70">— Beaver Institute</p>
        </div>
      </section>
    </div>
  );
}
