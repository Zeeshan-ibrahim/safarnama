import { type ReactNode, Suspense } from "react";
import { ExampleMap } from "@/components/landing/example-map";
import { PlaceArt } from "@/components/place-art";
import { toView } from "@/lib/journey-view";
import { getExample } from "@/lib/landing";

async function Route() {
  const journey = await getExample();
  if (!journey) {
    return <PlaceArt category="lake" seed="account" className="size-full" />;
  }
  return (
    <ExampleMap
      view={toView(journey)}
      across="(max-width: 47.99rem)"
      className="size-full"
    />
  );
}

/** The form first, with a journey beside it on wide screens and below it on phones. */
export function Split({ children }: { children: ReactNode }) {
  return (
    <div data-wide className="grid flex-1 md:grid-cols-2">
      <div className="mx-auto w-full max-w-md self-center px-4 py-8 sm:px-6 md:py-16">
        {children}
      </div>
      <div className="bg-panel mx-4 mb-8 h-72 overflow-hidden rounded-2xl md:m-0 md:h-auto md:min-h-[40rem] md:rounded-none">
        <Suspense fallback={null}>
          <Route />
        </Suspense>
      </div>
    </div>
  );
}
