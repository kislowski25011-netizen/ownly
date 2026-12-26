import type { Metadata } from "next";
import { NewPasswordForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "New password" };
export default function Page() {
  return <NewPasswordForm />;
}
