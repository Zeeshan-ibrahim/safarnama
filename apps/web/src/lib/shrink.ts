// Makes a photo small enough to send. Drawing it again also leaves out what cameras hide in
// the file, such as where it was taken.

const LONGEST = 2000;
const MAX_BYTES = 3_000_000;

/** The size to draw it at. Small pictures are never made bigger. */
export function fitWithin(width: number, height: number, longest = LONGEST) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Throws when the browser can't read the file as a picture. */
export async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitWithin(image.width, image.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff"; // a JPEG has no see-through parts
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", quality),
    );
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error("too big");
}
