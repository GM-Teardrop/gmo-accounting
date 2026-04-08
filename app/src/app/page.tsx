"use client";

import { useConfigCheck } from "@/lib/hooks/useConfigCheck";

export default function Home() {
  useConfigCheck();

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 p-6">
      <h1 className="text-2xl font-bold mb-4">GMO Accounting — Dashboard</h1>
      <p className="text-gray-400">
        Summary and detail reports will be available after Phase 4 review.
      </p>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-sm text-gray-400">Total Volume</div>
          <div className="text-2xl font-bold mt-1">—</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-sm text-gray-400">Transactions</div>
          <div className="text-2xl font-bold mt-1">—</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-sm text-gray-400">Paid</div>
          <div className="text-2xl font-bold mt-1">—</div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4">
          <div className="text-sm text-gray-400">Pending</div>
          <div className="text-2xl font-bold mt-1">—</div>
        </div>
      </div>

      <nav className="mt-8 flex gap-4">
        <a href="/settings" className="text-blue-400 hover:text-blue-300 text-sm">Settings</a>
      </nav>
    </div>
  );
}
