import { plural } from "./text.js";

/**
 * Weekly coach (M7): where the funnel leaks and three experiments for next week.
 * Rules, not a model: every suggestion follows from a number the person can see.
 */
export interface WeekNumbers {
  applied: number; answered: number; interviews: number; offers: number; rejected: number; ghosted: number;
  /** Jobs we showed this week and how many the person said "apply" to. */
  shown: number; picked: number;
  /** Eligible jobs on the market for them in the last 7 days. */
  eligibleWeek: number;
}

export interface CoachWeek {
  bottleneck: "few_applications" | "no_answers" | "no_interviews" | "no_offers" | "on_track" | "no_market";
  summary: string;
  experiments: string[];
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

const sent = (n: number) => `${n} ${plural(n, "подача", "подачі", "подач")}`;
const back = (n: number) => `${n} ${plural(n, "відповідь", "відповіді", "відповідей")}`;

export function coachWeek(w: WeekNumbers, last?: WeekNumbers): CoachWeek {
  const lines = [`За тиждень: ${sent(w.applied)}, ${back(w.answered)}, ${w.interviews} інтерв’ю${w.offers ? `, ${w.offers} ${plural(w.offers, "офер", "офери", "оферів")}` : ""}.`];
  if (last && last.applied) lines.push(`Тиждень тому: ${sent(last.applied)}, ${back(last.answered)}.`);

  if (w.eligibleWeek < 5) return {
    bottleneck: "no_market", summary: [...lines, "Під твій профіль цього тижня вийшло мало вакансій."].join(" "),
    experiments: [
      "Додай ще одну суміжну роль у профілі (наприклад, Backend поруч із Python Developer).",
      "Подумай, чи підходить тобі гібрид або офіс: у звіті видно, скільки вакансій це додасть.",
      "Перевір мінімальну зарплату: якщо вона вище за ринок, частина вакансій відсікається.",
    ],
  };
  if (w.applied < 5) return {
    bottleneck: "few_applications", summary: [...lines, `Найбільше втрачаємо на кількості подач: показали ${w.shown}, а обрано ${w.picked}.`].join(" "),
    experiments: [
      "Подай на 5 вакансій з добірки за тиждень, по одній на день.",
      "Якщо добірка не та, тисни «Не те» з причиною: так наступна буде точнішою.",
      "Почни з тих, де рекрутер відповідає активно: там шанс відповіді вищий.",
    ],
  };
  if (pct(w.answered, w.applied) < 15) return {
    bottleneck: "no_answers", summary: [...lines, `Відповідають на ${pct(w.answered, w.applied)}% подач, це мало: резюме або відгук не чіпляють.`].join(" "),
    experiments: [
      "Перепиши заголовок резюме під одну роль, яку шукаєш, без переліку всього підряд.",
      "Додай цифру хоча б у два досягнення: швидкість, гроші, користувачі, час.",
      "У відгуку перше речення про найсильніший факт під цю вакансію, а не «хочу у вашу команду».",
    ],
  };
  if (w.interviews === 0) return {
    bottleneck: "no_interviews", summary: [...lines, "Відповіді є, але до інтерв’ю не доходить: втрачаємо на скринінгу."].join(" "),
    experiments: [
      "Підготуй 60-секундну розповідь про себе під цю роль і проговори вголос.",
      "Май напоготові зарплатне очікування у вигляді вилки з ринку зі звіту.",
      "Після скринінгу пиши рекрутеру коротке «дякую» з одним фактом про результат.",
    ],
  };
  if (w.offers === 0) return {
    bottleneck: "no_offers", summary: [...lines, "Інтерв’ю є, тепер головне довести до оферу."].join(" "),
    experiments: [
      "Для кожного інтерв’ю підготуй 3 історії за схемою ситуація, дія, результат.",
      "Після кожного інтерв’ю запиши питання, на яких було складно, і підтягни їх.",
      "Попроси фідбек після відмови: одна відповідь дасть більше, ніж десять нових подач.",
    ],
  };
  return { bottleneck: "on_track", summary: [...lines, "Все йде добре."].join(" "), experiments: ["Порівняй офери за повною вартістю, не лише за ставкою.", "Не зупиняй пошук до підписаного оферу.", "Онови статуси в трекері, щоб картина була повною."] };
}

export function coachMessage(c: CoachWeek): string {
  return [`Тижневий підсумок`, "", c.summary, "", "Спробуй цього тижня:", ...c.experiments.map((e, i) => `${i + 1}. ${e}`)].join("\n");
}
