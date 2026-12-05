import { RecoveryPage } from "@/components/backend/recovery-page";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  return <RecoveryPage params={await searchParams} />;
}
