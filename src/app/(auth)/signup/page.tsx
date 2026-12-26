import { titled } from "@/i18n/server";
import { SignupForm } from "@/features/auth/forms";

export const generateMetadata = titled("Create account");
export default function Page() {
  return <SignupForm />;
}
