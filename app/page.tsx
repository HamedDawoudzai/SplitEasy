import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b bg-white px-6 py-4 flex items-center justify-between">
        <span className="text-xl font-bold text-indigo-600">SplitEasy</span>
        <div className="flex gap-4">
          <Link
            href="/login"
            className="text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="text-sm font-medium bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
          >
            Get started
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <h1 className="text-5xl font-bold text-gray-900 mb-4">
          Split expenses,{" "}
          <span className="text-indigo-600">not friendships</span>
        </h1>
        <p className="text-xl text-gray-500 max-w-xl mb-8">
          SplitEasy makes it simple to track shared expenses with friends,
          roommates, and travel companions. No more awkward money conversations.
        </p>
        <div className="flex gap-4">
          <Link
            href="/register"
            className="bg-indigo-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-indigo-700 text-lg"
          >
            Start for free
          </Link>
          <Link
            href="/login"
            className="border border-gray-300 text-gray-700 px-6 py-3 rounded-lg font-medium hover:bg-gray-50 text-lg"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-3xl w-full">
          {[
            {
              title: "Create groups",
              desc: "Organize expenses by trip, household, or project",
            },
            {
              title: "Add expenses",
              desc: "Log who paid and split the cost equally between chosen members",
            },
            {
              title: "Settle up",
              desc: "See exactly who owes what with simplified transactions",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="bg-white rounded-xl p-6 shadow-sm border text-left"
            >
              <h3 className="font-semibold text-gray-900 mb-2">{f.title}</h3>
              <p className="text-gray-500 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
