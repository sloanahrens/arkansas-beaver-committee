'use client';

import { useState } from "react";

export default function ContactPage() {
  const [formState, setFormState] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // In a real app, this would send the form data to an API
    console.log("Form submitted:", formState);
    setSubmitted(true);
  };

  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">Contact Us</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            Have questions about beavers? Need help with a beaver situation? We&apos;re
            here to help.
          </p>
        </div>
      </section>

      {/* Contact Form */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12">
            {/* Form */}
            <div>
              <h2 className="text-2xl font-bold text-[var(--forest-green)]">
                Send Us a Message
              </h2>
              <p className="mt-2 text-gray-600">
                Fill out the form below and we&apos;ll get back to you as soon as
                possible.
              </p>

              {submitted ? (
                <div className="mt-8 bg-[var(--cream)] rounded-xl p-8 text-center">
                  <span className="text-4xl">✓</span>
                  <h3 className="mt-4 text-xl font-semibold text-[var(--forest-green)]">
                    Message Sent!
                  </h3>
                  <p className="mt-2 text-gray-600">
                    Thank you for reaching out. We&apos;ll respond to your message
                    soon.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-8 space-y-6">
                  <div>
                    <label
                      htmlFor="name"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Name
                    </label>
                    <input
                      type="text"
                      id="name"
                      required
                      className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-[var(--forest-green)] focus:ring-[var(--forest-green)] focus:outline-none"
                      value={formState.name}
                      onChange={(e) =>
                        setFormState({ ...formState, name: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Email
                    </label>
                    <input
                      type="email"
                      id="email"
                      required
                      className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-[var(--forest-green)] focus:ring-[var(--forest-green)] focus:outline-none"
                      value={formState.email}
                      onChange={(e) =>
                        setFormState({ ...formState, email: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="subject"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Subject
                    </label>
                    <select
                      id="subject"
                      required
                      className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-[var(--forest-green)] focus:ring-[var(--forest-green)] focus:outline-none"
                      value={formState.subject}
                      onChange={(e) =>
                        setFormState({ ...formState, subject: e.target.value })
                      }
                    >
                      <option value="">Select a topic...</option>
                      <option value="help">I need help with beavers</option>
                      <option value="volunteer">I want to volunteer</option>
                      <option value="partner">Partnership inquiry</option>
                      <option value="media">Media inquiry</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="message"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Message
                    </label>
                    <textarea
                      id="message"
                      rows={5}
                      required
                      className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-[var(--forest-green)] focus:ring-[var(--forest-green)] focus:outline-none"
                      value={formState.message}
                      onChange={(e) =>
                        setFormState({ ...formState, message: e.target.value })
                      }
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-full bg-[var(--forest-green)] px-8 py-4 text-lg font-semibold text-white hover:bg-[var(--forest-green-dark)] transition-colors"
                  >
                    Send Message
                  </button>
                </form>
              )}
            </div>

            {/* Contact Info */}
            <div>
              <h2 className="text-2xl font-bold text-[var(--forest-green)]">
                Other Ways to Reach Us
              </h2>

              <div className="mt-8 space-y-6">
                <div
                  id="volunteer"
                  className="bg-[var(--cream)] rounded-xl p-6 scroll-mt-24"
                >
                  <h3 className="text-lg font-semibold text-[var(--bark-brown)]">
                    Volunteer With Us
                  </h3>
                  <p className="mt-2 text-gray-600">
                    Interested in helping with beaver conservation in Arkansas? We
                    welcome volunteers for education programs, field work, and
                    administrative support. Mention &quot;volunteer&quot; in your message!
                  </p>
                </div>

                <div
                  id="partner"
                  className="bg-[var(--cream)] rounded-xl p-6 scroll-mt-24"
                >
                  <h3 className="text-lg font-semibold text-[var(--bark-brown)]">
                    Partner With Us
                  </h3>
                  <p className="mt-2 text-gray-600">
                    Are you a land trust, conservation organization, or agency
                    interested in collaborating? We&apos;re always looking for partners
                    who share our vision for beaver conservation.
                  </p>
                </div>

                <div className="bg-[var(--teal)] text-white rounded-xl p-6">
                  <h3 className="text-lg font-semibold">Follow Us</h3>
                  <p className="mt-2 text-white/80">
                    Stay updated on our work and learn more about beavers in
                    Arkansas.
                  </p>
                  <div className="mt-4 flex gap-4">
                    <a
                      href="#"
                      className="text-white hover:text-[var(--golden)] transition-colors"
                    >
                      Facebook
                    </a>
                    <a
                      href="#"
                      className="text-white hover:text-[var(--golden)] transition-colors"
                    >
                      Instagram
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
