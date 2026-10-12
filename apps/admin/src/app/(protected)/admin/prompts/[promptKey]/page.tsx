import { PromptEditorPage } from '../../../../../features/prompts/components/prompt-editor-page';

export const dynamic = 'force-dynamic';

export default async function AdminPromptDetailPage({
  params,
}: {
  params: Promise<{ promptKey: string }>;
}) {
  const { promptKey } = await params;
  return <PromptEditorPage promptKey={decodeURIComponent(promptKey)} />;
}
