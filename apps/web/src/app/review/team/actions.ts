"use server";

import { revalidatePath } from "next/cache";
import { isRole, type TeamAction, type TeamResult } from "@/lib/account";
import { changePerson, invitePerson } from "@/lib/review-server";

// The API checks that whoever calls these is an admin.

export async function change(
  id: string,
  action: TeamAction,
  role?: string,
): Promise<TeamResult> {
  const result = await changePerson(id, action, role);
  revalidatePath("/review/team");
  return result;
}

export async function invite(form: FormData): Promise<TeamResult> {
  const value = (name: string) => {
    const entry = form.get(name);
    return typeof entry === "string" ? entry : "";
  };
  const role = value("role");
  const result = await invitePerson({
    name: value("name"),
    email: value("email"),
    role: isRole(role) ? role : "user",
  });
  revalidatePath("/review/team");
  return result;
}
