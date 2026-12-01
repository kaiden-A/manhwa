import LibraryClient from "@/components/library/LibraryClient";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LibraryPage({ searchParams }: Props) {
  const params = await searchParams;
  const status = typeof params.status === "string" ? params.status : undefined;
  return <LibraryClient initialStatus={status} />;
}
