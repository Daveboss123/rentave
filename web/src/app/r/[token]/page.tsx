import { SharedRecord } from "@/components/shared-record";

export const metadata = { title: "Rent record" };

export default async function SharedRecordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="narrow" style={{ paddingTop: 48 }}>
      <SharedRecord token={token} />
    </div>
  );
}
