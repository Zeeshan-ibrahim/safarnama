import type { Metadata } from "next";
import { ServiceUnavailable } from "@/components/notice";
import { ReviewerBar } from "@/components/reviewer-bar";
import { Team } from "@/components/team/team";
import { rolesToGive } from "@/lib/account";
import { getAccount, getTeam, requireAccess } from "@/lib/review-server";
import { change, invite } from "./actions";

export const metadata: Metadata = { title: "Team", robots: { index: false } };

export default async function TeamPage() {
  const [people, account] = await Promise.all([getTeam(), getAccount()]);
  const failure = !people.ok ? people : !account.ok ? account : null;
  if (failure) {
    requireAccess(failure);
    return (
      <ServiceUnavailable
        failure={failure}
        title="We can't load the team right now"
      />
    );
  }
  if (!people.ok || !account.ok) return null;
  return (
    <>
      <ReviewerBar account={account.data} />
      <Team
        people={people.data}
        roles={rolesToGive(account.data.role)}
        change={change}
        invite={invite}
      />
    </>
  );
}
