import { NewLeaseWizard } from "@/components/new-lease-wizard";

export const metadata = { title: "New lease" };

export default function NewLeasePage() {
  return (
    <div className="shell app-page">
      <NewLeaseWizard />
    </div>
  );
}
