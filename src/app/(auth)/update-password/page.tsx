import { titled } from "@/i18n/server";
import { NewPasswordForm } from "@/features/auth/forms";

export const generateMetadata = titled("New password");
export default function Page() {
  return <NewPasswordForm />;
}
