import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6">
      <h1 className="text-4xl font-bold">SplitEasy</h1>
      <p className="text-gray-500">Split expenses with friends effortlessly.</p>
      <div className="flex gap-4">
        <Link href="/login" className="px-4 py-2 border rounded hover:bg-gray-50">Log in</Link>
        <Link href="/register" className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700">Get started</Link>
      </div>
    </div>
  );
}
