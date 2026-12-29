import { MessageCircle } from "lucide-react";
import { CopyLink } from "@/components/copy-link";
import { Dialog } from "@/components/dialog";

export function ShareDialog({
  title,
  href,
  onClose,
}: {
  title: string;
  href: string;
  onClose: () => void;
}) {
  const link = new URL(href, window.location.href).toString();
  return (
    <Dialog title="Share this journey" onClose={onClose}>
      <p className="mt-3">
        Anyone with this link can read this journey, without an account. They
        need one to make a copy.
      </p>
      <CopyLink link={link} label="Link to this journey" />
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${link}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-second mt-3 min-h-12 w-full"
      >
        <MessageCircle aria-hidden="true" className="size-5" />
        Send on WhatsApp
      </a>
    </Dialog>
  );
}
