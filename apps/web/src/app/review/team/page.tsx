import type { Metadata } from "next";
import { ServiceUnavailable } from "@/components/notice";
import { ReviewerBar } from "@/components/reviewer-bar";
import { Team } from "@/components/team/team";
import { getAccount, getTeam, requireAccess } from "@/lib/review-server";
import { change, invite } from "./actions";

export const metadata: Metadata = { title: "Team", robots: { index: false } };

export default async function TeamPage() {
  const [people, account] = await Promise.all([getTeam(), getAccount()]);
  if (!people.ok) {
    requireAccess(people);
    return (
      <ServiceUnavailable
        failure={people}
        title="We can't load the team right now"
      />
    );
  }
  return (
    <>
      {account.ok && <ReviewerBar account={account.data} />}
      <Team people={people.data} change={change} invite={invite} />
    </>
  );
}
