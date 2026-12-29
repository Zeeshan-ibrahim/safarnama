// Pictures as our team sees them. Mirrors apps/api/src/safarnama_api/pictures/service.py.

import type { Picture } from "./api";

export const MAX_PICTURES = 8;

export interface TeamPicture extends Picture {
  id: string;
  uploader: string;
  created_at: string;
}

const ERRORS: Record<string, string> = {
  pictures_not_set_up:
    "Pictures aren't set up yet. The API needs its Cloudinary address.",
  too_many_pictures: `A place can have ${MAX_PICTURES} pictures. Remove one first.`,
  picture_store_failed:
    "Cloudinary didn't accept that. Nothing was changed. Please try again.",
  picture_too_big: "That picture is too big.",
  not_a_jpeg: "That file isn't a picture we can use.",
  item_not_found: "This picture or place is no longer there.",
  not_signed_in: "Your sign-in has ended. Sign in again in another tab.",
};

export const pictureError = (code: string) =>
  ERRORS[code] ?? "Not saved. Please try again.";
