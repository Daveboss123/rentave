import { LeaseRoom } from "@/components/lease-room";

export const metadata = { title: "Lease" };

export default async function LeasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LeaseRoom id={id} />;
}
