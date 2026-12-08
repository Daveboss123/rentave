import { InviteAccept } from "@/components/invite-accept";

export const metadata = { title: "Invitation" };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="narrow" style={{ paddingTop: 48 }}>
      <InviteAccept id={id} />
    </div>
  );
}
