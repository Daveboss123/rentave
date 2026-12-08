import { PayRent } from "@/components/pay-rent";

export const metadata = { title: "Pay rent" };

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ period?: string; topup?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return (
    <div className="shell" style={{ paddingTop: 48 }}>
      <PayRent id={id} period={query.period} topup={query.topup === "1"} />
    </div>
  );
}
