"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <button
        type="button"
        onClick={() => retry()}
        className="bg-accent text-page mt-4 rounded-md px-4 py-2 font-medium"
      >
        Try again
      </button>
    </div>
  );
}
