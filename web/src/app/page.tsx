import { aevumTestnet } from "@aevum-kit/aevum";

export default function Home() {
  return (
    <main>
      <h1>Rent Vault</h1>
      <p>Rent, paid monthly. Protected both ways.</p>
      <p>The payment app is not live yet. Settlement is planned for {aevumTestnet.name}.</p>
    </main>
  );
}
