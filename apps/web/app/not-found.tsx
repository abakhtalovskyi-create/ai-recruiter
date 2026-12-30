import Link from "next/link";
import { Lost } from "@/components/lost";

export default function NotFound() {
  return <Lost title="Такої сторінки немає" text="Можливо, вакансію вже прибрали або посилання неповне."><Link className="btn" href="/app">До кабінету</Link></Lost>;
}
