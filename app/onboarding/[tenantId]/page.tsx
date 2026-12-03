import { Preview } from "./preview";

export default async function PreviewPage({ params }: PageProps<"/onboarding/[tenantId]">) {
  const { tenantId } = await params;
  return <Preview key={tenantId} tenantId={tenantId} />;
}
