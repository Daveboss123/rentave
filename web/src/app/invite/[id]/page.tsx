import { InviteAccept } from "@/components/invite-accept";

export const metadata = { title: "Lease invitation" };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="shell invite-page">
      <InviteAccept id={id} />
    </div>
  );
}
