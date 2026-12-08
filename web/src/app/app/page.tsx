import { Dashboard } from "@/components/dashboard";

export const metadata = { title: "Your leases" };

export default function AppPage() {
  return (
    <div className="shell app-page">
      <Dashboard />
    </div>
  );
}
