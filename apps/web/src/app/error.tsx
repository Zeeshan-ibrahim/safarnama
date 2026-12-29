"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-title">Something went wrong</h1>
      <button
        type="button"
        onClick={() => retry()}
        className="btn btn-main mt-4"
      >
        Try again
      </button>
    </div>
  );
}
