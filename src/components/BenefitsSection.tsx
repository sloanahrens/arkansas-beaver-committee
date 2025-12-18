const benefits = [
  {
    title: 'Water Quality',
    description:
      'Beaver ponds filter sediments, pesticides, and fertilizers, improving water quality for downstream communities and wildlife.',
    icon: '💧',
  },
  {
    title: 'Flood Control',
    description:
      'Beaver dams slow floodwaters and store water during droughts, helping communities become more resilient to extreme weather.',
    icon: '🌊',
  },
  {
    title: 'Wildlife Habitat',
    description:
      'Beaver wetlands support an incredible diversity of life—from fish and amphibians to waterfowl and songbirds.',
    icon: '🦆',
  },
  {
    title: 'Carbon Storage',
    description:
      'Beaver-created wetlands are powerful carbon sinks, helping mitigate climate change by storing carbon in pond sediments.',
    icon: '🌱',
  },
  {
    title: 'Groundwater Recharge',
    description:
      'Beaver ponds help replenish aquifers, maintaining stream flows during dry periods and supporting agricultural irrigation.',
    icon: '⛰️',
  },
  {
    title: 'Fire Resilience',
    description:
      'Beaver wetlands create natural firebreaks and refugia for wildlife during increasingly common wildfires.',
    icon: '🔥',
  },
];

export default function BenefitsSection() {
  return (
    <section className="py-20 bg-[var(--cream)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-[var(--forest-green)] sm:text-4xl">
            Why Beavers Are Essential
          </h2>
          <p className="mt-4 text-lg text-gray-600">
            Often called &quot;ecosystem engineers,&quot; beavers create and maintain wetland habitats
            that provide countless benefits to both wildlife and human communities.
          </p>
        </div>

        <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((benefit) => (
            <div
              key={benefit.title}
              className="bg-white rounded-2xl p-8 shadow-sm hover:shadow-md transition-shadow"
            >
              <span className="text-4xl">{benefit.icon}</span>
              <h3 className="mt-4 text-xl font-semibold text-[var(--bark-brown)]">
                {benefit.title}
              </h3>
              <p className="mt-2 text-gray-600">{benefit.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
