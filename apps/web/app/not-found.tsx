import Link from "next/link";
import { Lost } from "@/components/lost";
import { Reach, support } from "@/components/offer";
import { currentUser } from "@/lib/auth";

export default async function NotFound() {
  const user = await currentUser();
  return <Lost title="Такої сторінки немає" text="Можливо, вакансію вже прибрали або посилання неповне."><Link className="btn" href={user ? "/app" : "/"}>{user ? "До кабінету" : "На головну"}</Link>{support().any && <p className="muted" style={{ marginTop: 20 }}>Щось зламалося? <Reach /></p>}</Lost>;
}
