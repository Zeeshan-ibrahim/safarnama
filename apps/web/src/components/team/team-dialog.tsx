import { useState, useTransition } from "react";
import { CopyLink } from "@/components/copy-link";
import { Dialog } from "@/components/dialog";
import { Message } from "@/components/notice";
import {
  NO_ANSWER,
  type Person,
  type Role,
  ROLES,
  type TeamAction,
  type TeamResult,
} from "@/lib/account";

export type Open =
  { what: "invite"; person?: undefined } | { what: TeamAction; person: Person };

function RoleChoice({ start, roles }: { start: Role; roles: Role[] }) {
  return (
    <fieldset className="mt-4">
      <legend className="label">What can they do?</legend>
      {roles.map((role) => (
        <label key={role} className="flex min-h-11 items-start gap-3 py-2">
          <input
            type="radio"
            name="role"
            value={role}
            defaultChecked={role === start}
            className="accent-pine mt-0.5 size-5 shrink-0"
          />
          <span>
            <span className="font-semibold">{ROLES[role].label}</span>
            <span className="text-muted block text-sm">{ROLES[role].can}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const TEXT_FIELD = "field mt-1.5";

/** The words for each change: a title, what it does, the button and what to say after. */
function wording({ what, person }: Open) {
  const name = person?.name ?? "";
  switch (what) {
    case "invite":
      return {
        title: "Invite someone",
        text: "We don't send emails. You copy a link and send it yourself.",
        button: "Make an invite link",
        done: "",
      };
    case "approve":
      return {
        title: `Approve ${name}?`,
        text: "They can sign in straight away, as a user. We don't send emails, so tell them yourself.",
        button: "Approve",
        done: `${name} can sign in now.`,
      };
    case "decline":
      return {
        title: `Decline ${name}?`,
        text: "This deletes the request. They could ask again.",
        button: "Decline",
        done: `The request from ${name} was deleted.`,
      };
    case "role":
      return {
        title: `Change role: ${name}`,
        text: "The change works straight away.",
        button: "Save",
        done: `The role of ${name} was changed.`,
      };
    case "block":
      return {
        title: `Block ${name}?`,
        text: `This signs them out everywhere, straight away. ${
          person.answers > 0 ? "Their answers stay in use." : ""
        }`,
        button: `Block ${name}`,
        done: `${name} is blocked.`,
      };
    case "unblock":
      return {
        title: `Unblock ${name}?`,
        text: `They can sign in again as: ${ROLES[person.role].label}.`,
        button: "Unblock",
        done: `${name} is unblocked.`,
      };
    case "link":
      return {
        title: `New link for ${name}?`,
        text: "Their old password and links stop working, and they are signed out. They use the new link to choose a password.",
        button: "Make a new link",
        done: "",
      };
  }
}

export function TeamDialog({
  open,
  roles,
  change,
  invite,
  onClose,
  onDone,
}: {
  open: Open;
  roles: Role[];
  change: (
    id: string,
    action: TeamAction,
    role?: string,
  ) => Promise<TeamResult>;
  invite: (form: FormData) => Promise<TeamResult>;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { what, person } = open;
  const { title, text, button, done } = wording(open);

  if (token) {
    return (
      <Dialog
        title={person ? `Link for ${person.name}` : "Invite link"}
        onClose={onClose}
      >
        <p className="mt-3">
          It works once, for 7 days. Copy it now, because you can&apos;t see it
          again. Send it only to them.
        </p>
        {/* After the #, so browsers never send it to a server or put it in its logs. */}
        <CopyLink
          link={`${window.location.origin}/review/set-password#${token}`}
          label="Private link"
        />
        <button
          type="button"
          onClick={onClose}
          className="btn btn-second mt-3 min-h-12 w-full"
        >
          Done
        </button>
      </Dialog>
    );
  }

  function submit(form: FormData) {
    start(async () => {
      let result: TeamResult;
      try {
        const role = form.get("role");
        result = person
          ? await change(
              person.id,
              what as TeamAction,
              typeof role === "string" ? role : undefined,
            )
          : await invite(form);
      } catch {
        result = { error: NO_ANSWER };
      }
      if (result.error !== null) setError(result.error);
      else if (result.token) setToken(result.token);
      else onDone(done);
    });
  }

  const danger = what === "block" || what === "decline";
  return (
    <Dialog title={title} onClose={onClose}>
      {/* Not `action`: React would clear what was typed when it fails. */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(new FormData(event.currentTarget));
        }}
      >
        <p className="mt-3">{text}</p>
        {what === "invite" && (
          <>
            <label className="label mt-4">
              Name
              <input
                name="name"
                required
                maxLength={80}
                autoComplete="off"
                className={TEXT_FIELD}
              />
            </label>
            <label className="label mt-4">
              Email
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                autoComplete="off"
                className={TEXT_FIELD}
              />
            </label>
          </>
        )}
        {what === "invite" && <RoleChoice start="reviewer" roles={roles} />}
        {what === "role" && <RoleChoice start={person.role} roles={roles} />}
        {error && (
          <div role="alert" className="mt-4">
            <Message tone="alert">{error}</Message>
          </div>
        )}
        <button
          type="submit"
          disabled={pending}
          className={`btn mt-5 min-h-12 w-full ${danger ? "bg-alert text-page" : "btn-main"}`}
        >
          {pending ? "Please wait…" : button}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="btn btn-second mt-3 min-h-12 w-full"
        >
          Cancel
        </button>
      </form>
    </Dialog>
  );
}
