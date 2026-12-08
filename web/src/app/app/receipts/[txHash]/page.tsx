import { ReceiptView } from "@/components/receipt-view";

export const metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ txHash: string }> }) {
  const { txHash } = await params;
  return (
    <div className="shell app-page">
      <ReceiptView hash={txHash} />
    </div>
  );
}
