import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="text-3xl font-semibold">We can&apos;t find that page</h1>
      <p className="mt-3">
        The place may not be in our catalogue yet.{" "}
        <Link href="/" className="link">
          See all destinations
        </Link>
      </p>
    </>
  );
}
