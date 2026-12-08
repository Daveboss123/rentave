import { MoveOut } from "@/components/moveout";

export const metadata = { title: "Move-out" };

export default async function MoveOutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="shell" style={{ paddingTop: 48 }}>
      <MoveOut id={id} />
    </div>
  );
}
