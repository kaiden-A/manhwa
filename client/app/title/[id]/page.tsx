import TitleClient from "@/components/title/TitleClient";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function TitlePage({ params }: Props) {
  const { id } = await params;
  return <TitleClient entryId={Number(id)} />;
}
