import { signOut } from "@/app/review/actions";

export function ReviewerBar({ name }: { name: string }) {
  return (
    <form
      action={signOut}
      className="text-muted mb-6 flex items-center justify-between gap-4 text-sm"
    >
      <span>Signed in as {name}</span>
      <button type="submit" className="link">
        Sign out
      </button>
    </form>
  );
}
