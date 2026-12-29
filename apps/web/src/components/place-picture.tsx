import type { Picture } from "@/lib/api";
import { PlaceArt } from "./place-art";

/** The store already makes a small and a large copy, so Next.js doesn't need to resize. */
export function Photo({
  picture,
  sizes,
  className,
  decorative = false,
}: {
  picture: Picture;
  sizes: string;
  className?: string;
  /** When the words beside it already say the same. */
  decorative?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={picture.small}
      srcSet={`${picture.small} 640w, ${picture.large} 1600w`}
      sizes={sizes}
      alt={decorative ? "" : picture.alt}
      loading="lazy"
      decoding="async"
      className={`bg-panel object-cover ${className}`}
    />
  );
}

/** A photo of the place, or a drawing of its kind when we have none. */
export function PlacePicture({
  picture,
  category,
  seed,
  className,
}: {
  picture: Picture | undefined;
  category: string | null;
  seed: string;
  className: string;
}) {
  return picture ? (
    <Photo
      picture={picture}
      sizes="(min-width: 64rem) 22rem, (min-width: 40rem) 45vw, 92vw"
      className={className}
      decorative
    />
  ) : (
    <PlaceArt category={category} seed={seed} className={className} />
  );
}

/** Every photo of a place: the main one large, the others below it. */
export function Gallery({ pictures }: { pictures: Picture[] }) {
  const [main, ...others] = pictures;
  if (!main) return null;
  return (
    <div className="mt-5 max-w-3xl">
      <Photo
        picture={main}
        sizes="(min-width: 50rem) 48rem, 92vw"
        className="aspect-[8/5] w-full rounded-2xl"
      />
      <PhotoGrid pictures={others} />
    </div>
  );
}

export function PhotoGrid({ pictures }: { pictures: Picture[] }) {
  if (pictures.length === 0) return null;
  return (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {pictures.map((picture) => (
        <li key={picture.small}>
          <a href={picture.large} className="block">
            <Photo
              picture={picture}
              sizes="(min-width: 50rem) 22rem, 45vw"
              className="aspect-[8/5] w-full rounded-lg"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
