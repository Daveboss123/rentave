import { ReceiptView } from "@/components/receipt-view";

export const metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ txHash: string }> }) {
  const { txHash } = await params;
  return (
    <div className="narrow" style={{ paddingTop: 48 }}>
      <ReceiptView hash={txHash} />
    </div>
  );
}
