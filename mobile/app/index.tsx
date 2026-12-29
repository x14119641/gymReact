import { useAuth } from "@/src/store/auth";
import { userProfileRecord } from "@/src/store/profile";
import { getAuthDestination } from "@/src/services/authReadiness";
import { retryAuthInitialization } from "@/src/services/authBootstrap";
import AuthInitializationScreen from "@/src/components/AuthInitializationScreen";

export default function Index() {
  const availability = userProfileRecord((s) => s.availability);
  const destination = useAuth((s) => getAuthDestination(s, availability));

  return (
    <AuthInitializationScreen
      loading={destination === "loading"}
      onRetry={() => {
        retryAuthInitialization();
      }}
      onSignOut={() => {
        void useAuth.getState().logout();
      }}
    />
  );
}
