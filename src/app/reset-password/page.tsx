import { RecoveryPage } from "@/components/backend/recovery-page";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return <RecoveryPage reset params={await searchParams} />;
}
