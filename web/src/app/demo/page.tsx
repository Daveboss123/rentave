import { DemoPlayer } from "@/components/demo-player";

export const metadata = { title: "Recorded demo" };

export default function DemoPage() {
  return (
    <div className="shell" style={{ paddingTop: 48 }}>
      <DemoPlayer />
    </div>
  );
}
