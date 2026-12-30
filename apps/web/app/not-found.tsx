import Link from "next/link";

export default function NotFound() {
  return <div className="narrow"><h1>Такої сторінки немає</h1><p className="muted">Можливо, вакансію вже прибрали або посилання неповне.</p><p><Link className="btn" href="/app">До кабінету</Link></p></div>;
}
