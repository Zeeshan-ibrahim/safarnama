"use client";

import {
  Ban,
  CircleCheck,
  Clock,
  type LucideIcon,
  Mail,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import type {
  Person,
  PersonStatus,
  Role,
  TeamAction,
  TeamResult,
} from "@/lib/account";
import { ROLES } from "@/lib/account";
import { formatDate } from "@/lib/format";
import { type Open, TeamDialog } from "./team-dialog";

const STATUS: Record<
  PersonStatus,
  { label: string; Icon: LucideIcon; colour: string }
> = {
  waiting: { label: "Waiting", Icon: Clock, colour: "text-lake" },
  invited: { label: "Invited", Icon: Mail, colour: "text-muted" },
  active: { label: "Active", Icon: CircleCheck, colour: "text-pine" },
  blocked: { label: "Blocked", Icon: Ban, colour: "text-alert" },
};

function Status({ status }: { status: PersonStatus }) {
  const { label, Icon, colour } = STATUS[status];
  return (
    <span
      className={`flex items-center gap-1.5 text-sm font-semibold ${colour}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </span>
  );
}

const ROW =
  "border-line grid gap-x-6 gap-y-3 border-t py-4 lg:grid-cols-[1fr_9rem_24rem] lg:items-center";

export function Team({
  people,
  roles,
  change,
  invite,
}: {
  people: Person[];
  /** The roles whoever is looking may give. */
  roles: Role[];
  change: (
    id: string,
    action: TeamAction,
    role?: string,
  ) => Promise<TeamResult>;
  invite: (form: FormData) => Promise<TeamResult>;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [message, setMessage] = useState("");
  const waiting = people.filter((p) => p.status === "waiting");
  const others = people.filter((p) => p.status !== "waiting");

  const button = (person: Person, what: Open["what"], label: string) => (
    <button
      type="button"
      aria-label={`${label}: ${person.name}`}
      onClick={() => {
        setMessage("");
        setOpen({ what, person } as Open);
      }}
      className={`btn px-4 ${what === "approve" ? "btn-main" : "btn-second"}`}
    >
      {label}
    </button>
  );
  const who = (person: Person, detail: string) => (
    <div className="min-w-0">
      <p className="font-semibold break-words">
        {person.name}
        {person.is_you && <span className="font-normal"> (you)</span>}
      </p>
      <p className="text-muted text-sm break-all">{person.email}</p>
      <p className="text-muted text-sm">{detail}</p>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-title">Team</h1>
          <p className="text-muted mt-1">
            Who has an account, and what they can do.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMessage("");
            setOpen({ what: "invite" });
          }}
          className="btn btn-main min-h-12 w-full sm:w-auto"
        >
          <UserPlus aria-hidden="true" className="size-5" />
          Invite someone
        </button>
      </div>
      <p role="status" className="mt-4 min-h-6 font-medium">
        {message}
      </p>

      <section aria-labelledby="requests" className="mt-4">
        <h2 id="requests" className="text-subheading mb-3">
          Waiting for approval ({waiting.length})
        </h2>
        {waiting.length === 0 && (
          <p className="text-muted">Nobody is waiting.</p>
        )}
        <ul>
          {waiting.map((person) => (
            <li key={person.id} className={ROW}>
              {who(person, `Asked on ${formatDate(person.created_at)}`)}
              <Status status={person.status} />
              <div className="flex flex-wrap gap-2">
                {button(person, "approve", "Approve")}
                {button(person, "decline", "Decline")}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="people" className="mt-10">
        <h2 id="people" className="text-subheading mb-3">
          People ({others.length})
        </h2>
        <ul>
          {others.map((person) => (
            <li key={person.id} className={ROW}>
              {who(
                person,
                [
                  person.last_sign_in_at
                    ? `Last sign-in ${formatDate(person.last_sign_in_at)}`
                    : "Hasn't signed in yet",
                  person.answers === 1
                    ? "1 answer"
                    : `${person.answers} answers`,
                ].join(" · "),
              )}
              <div>
                <p className="font-medium">{ROLES[person.role].label}</p>
                <Status status={person.status} />
              </div>
              {person.can_change && (
                <div className="flex flex-wrap gap-2">
                  {button(person, "role", "Change role")}
                  {person.status === "blocked"
                    ? button(person, "unblock", "Unblock")
                    : button(person, "link", "New link")}
                  {person.status !== "blocked" &&
                    button(person, "block", "Block")}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {open && (
        <TeamDialog
          open={open}
          roles={roles}
          change={change}
          invite={invite}
          onClose={() => setOpen(null)}
          onDone={(text) => {
            setMessage(text);
            setOpen(null);
          }}
        />
      )}
    </>
  );
}
