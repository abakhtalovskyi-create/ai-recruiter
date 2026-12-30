import { Flash } from "@/components/toast";

export default async function Users({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  return <><Flash text={(await searchParams).done === "deleted" && "Людину і всі її дані видалено"} /><div className="blank" style={{ marginTop: 24 }}><h2>Обери людину</h2><p>Тут буде видно, що вона шукає, де зупинилася і чим можна допомогти.</p></div></>;
}
