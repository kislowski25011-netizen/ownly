import { titled } from "@/i18n/server";
import { ForgotForm } from "@/features/auth/forms";

export const generateMetadata = titled("Reset password");
export default function Page() {
  return <ForgotForm />;
}
