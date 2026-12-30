import { Flash } from "@/components/toast";

const DONE = { retry: "Резюме знову в черзі", applied: "Профіль створено, людина побачить факти для перевірки" };

export default async function Cvs({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  return <><Flash text={!!done && DONE[done as keyof typeof DONE]} /><div className="blank" style={{ marginTop: 24 }}><h2>Обери резюме</h2><p>Кожне відкриття записується в журнал, тому нічого не показуємо наперед.</p></div></>;
}
