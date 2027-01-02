/** One hand-made set: 20px grid, 1.6 stroke, square joints where the thing has corners. */
const P = {
  today: <><path d="M3.5 5h13v11.5h-13z" /><path d="M3.5 8.5h13M7 2.8V6M13 2.8V6" /><path d="m7.3 12.6 1.9 1.8 3.6-3.7" /></>,
  jobs: <><path d="M3 4.5h9M3 10h6M3 15.5h9" /><circle cx="15.6" cy="10" r="1.9" fill="currentColor" /></>,
  path: <><path d="M4 17c0-4 12-3 12-7.500S8 6.500 8 3.500" /><circle cx="8" cy="3.500" r="1.300" fill="currentColor" /><circle cx="4" cy="17" r="1.300" fill="currentColor" /></>,
  apps: <><path d="M17 3 8.6 11.4M17 3l-5.2 14-3.2-5.6L3 8.2z" /></>,
  report: <><path d="M3 17V3M3 17h14" /><circle cx="7.4" cy="12.6" r="1.4" /><circle cx="11.2" cy="8.8" r="1.4" /><circle cx="15.2" cy="5" r="1.9" fill="currentColor" /></>,
  me: <><circle cx="10" cy="6.6" r="3.3" /><path d="M3.6 17c.6-3.7 3.2-5.6 6.4-5.6s5.8 1.9 6.4 5.6" /></>,
  gear: <><path d="M3 6h7M14 6h3M3 14h3M10 14h7" /><circle cx="12" cy="6" r="2" /><circle cx="8" cy="14" r="2" /></>,
  globe: <><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2.4 2 3.5 4.3 3.5 7s-1.1 5-3.5 7c-2.4-2-3.5-4.3-3.5-7S7.6 5 10 3z" /></>,
  more: <><circle cx="4.5" cy="10" r="1.5" fill="currentColor" stroke="none" /><circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" /><circle cx="15.5" cy="10" r="1.5" fill="currentColor" stroke="none" /></>,
  search: <><circle cx="8.7" cy="8.7" r="5.2" /><path d="m12.6 12.6 4.4 4.4" /></>,
  people: <><circle cx="7.3" cy="7" r="2.8" /><path d="M2 16.5c.4-3 2.5-4.6 5.3-4.6s4.9 1.6 5.3 4.6M13 4.5a2.8 2.8 0 0 1 0 5M15 12.3c1.7.7 2.7 2.1 3 4.2" /></>,
  cv: <><path d="M5 2.8h7l3.5 3.5v11H5z" /><path d="M7.8 10h5M7.8 13.2h5" /></>,
  money: <><path d="M2.8 5.5h14.4v9H2.8z" /><circle cx="10" cy="10" r="2" /></>,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  out: <><path d="M8 4H4v12h12v-4M11 3.5h5.5V9M16 4l-7 7" /></>,
  check: <path d="m4 10.5 4 4 8-9" />,
  bookmark: <path d="M5.5 3h9v14L10 13.4 5.5 17z" />,
  back: <path d="M12 4.5 6.5 10l5.5 5.5" />,
  exit: <><path d="M11 3.5H4.5v13H11M8.5 10H17M14 7l3 3-3 3" /></>,
  sort: <path d="M4 6h12M4 10h8M4 14h4" />,
  next: <path d="M8 4.5 13.5 10 8 15.5" />,
  down: <path d="m5 8 5 5 5-5" />,
  undo: <><path d="M4 8h8a4 4 0 0 1 0 8H7M7 4.5 3.5 8 7 11.5" /></>,
  file: <><path d="M10 13V3.5M6.5 7 10 3.5 13.5 7" /><path d="M3.5 12v4.5h13V12" /></>,
  edit: <><path d="M4 16l.8-3.4L13.2 4.2l2.6 2.6-8.4 8.4z" /></>,
  bell: <><path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13zM8.5 17.5h3" /></>,
  rail: <><path d="M3 4h14v12H3zM8 4v12" /></>,
  site: <><path d="M3 9.2 10 3.5l7 5.7" /><path d="M5 8v8.5h10V8" /></>,
} as const;
export type IconName = keyof typeof P;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{P[name]}</svg>;
}
