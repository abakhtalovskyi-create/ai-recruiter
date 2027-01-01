import Link from "next/link";
import { Lost } from "@/components/lost";
import { Reach, support } from "@/components/offer";
import { currentUser } from "@/lib/auth";
import { rich } from "@/lib/rich";
import { getT } from "@/lib/i18n";

export default async function NotFound() {
  const t = await getT();
  const user = await currentUser();
  return <Lost title={t("It’s dark here")} text={t("There is no such page: the job has been taken down or the link is not complete. There’s only a cat called Offer here, and he pretends it’s meant to be this way.")}><Link className="btn" href={user ? "/app" : "/"}>{user ? t("To my account##go") : t("To the front page")}</Link>{support().any && <p className="muted" style={{ marginTop: 20 }}>{rich(t, "Is something broken? {reach}", { reach: <Reach /> })}</p>}</Lost>;
}
