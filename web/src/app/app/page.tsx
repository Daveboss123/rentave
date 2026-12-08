import { Dashboard } from "@/components/dashboard";

export const metadata = { title: "Your leases" };

export default function AppPage() {
  return (
    <div className="shell" style={{ paddingTop: 48 }}>
      <Dashboard />
    </div>
  );
}
