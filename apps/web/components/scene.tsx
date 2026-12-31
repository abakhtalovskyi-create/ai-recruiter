/** The two who walk through the site: a person looking for work, and a cat called Офер. Flat shapes, drawn by hand. */

/** Seen from behind, because the one looking at all those windows is the reader. */
export function Walker({ winter = true }: { winter?: boolean }) {
  return (
    <svg className="walker" viewBox="0 0 110 176" width="110" height="176" aria-hidden="true">
      <ellipse cx="53" cy="171" rx="34" ry="4.500" fill="#050918" opacity=".55" />
      <g className="leg a"><path d="M37 118h14l-1 44H38z" fill="#26304f" /><path d="M36 158h15v9q0 4-4 4H37q-5 0-4-5z" fill="#5b3422" /></g>
      <g className="leg b"><path d="M55 118h14l-1 44H56z" fill="#1f2844" /><path d="M55 158h15l3 8q1 5-4 5H58q-3 0-3-4z" fill="#4d2b1c" /></g>
      <g className="upper">
        <path d="M31 70q-12 6-15 40q0 6 6 6q5 0 6-6l6-26z" fill="#c94331" />
        <path d="M33 64q20-9 40 0q6 4 7 14l5 46q-32 9-64 0l5-46q1-10 7-14z" fill="#e2553d" />
        <path d="M74 66q8 4 11 20l5 22q1 6-5 7q-5 0-6-5l-8-22z" fill="#c94331" />
        <path d="M22 124q31 9 62 0l-1-8q-30 8-60 0z" fill="#c94331" />
        <g transform="rotate(9 92 104)"><path d="M78 88h26v34H78z" fill="#f7ecd6" /><path d="M80 84h26v34H80z" fill="#fffaf0" /><path d="M84 91h14M84 97h18M84 103h11" stroke="#b9a98c" strokeWidth="2" /><path d="M76 92h10l3 4h14v30H76z" fill="#e9a63a" /></g>
        <circle cx="86" cy="112" r="5" fill="#f1b68e" /><circle cx="22" cy="114" r="5" fill="#f1b68e" />
        <path d="M39 60q-1-10 14-10t14 10" fill="none" stroke="#1b5b60" strokeWidth="4" />
        <rect x="33" y="64" width="40" height="48" rx="11" fill="#277a80" /><rect x="38" y="86" width="30" height="20" rx="6" fill="#1e666c" /><path d="M38 92h30" stroke="#154d52" strokeWidth="2" /><path d="M43 70h20" stroke="#f7ecd6" strokeWidth="3" strokeLinecap="round" /><circle cx="44" cy="80" r="3.400" fill="#ffd268" /><circle cx="62" cy="79" r="2.600" fill="#f4836b" />
        <g className="head">
          <path d="M37 44q0 12 16 12t16-12l-1-9H38z" fill="#4a2a1b" />
          {winter ? <><path d="M35 38q-1-25 18-25t18 25z" fill="#f3e6cb" /><path d="M41 34q1-14 6-19M53 34V13M65 34q-1-14-6-19" stroke="#dcc9a4" strokeWidth="2" fill="none" /><rect x="33" y="33" width="40" height="10" rx="5" fill="#fff6e2" /><circle cx="53" cy="11" r="7" fill="#ffd268" /></> : <path d="M34 42q-3-28 19-28t19 28q-8 5-19 5t-19-5z" fill="#5b3524" />}
        </g>
        {winter && <><path className="tail" d="M42 58q-18 4-34-4l-2 9q18 9 38 3z" fill="#ffc53d" /><path d="M35 49q18 9 36 0l2 9q-20 11-40 0z" fill="#ffd268" /><path d="M40 53l2 9M50 56v8M61 55l-1 8" stroke="#e2a322" strokeWidth="2" /></>}
      </g>
    </svg>
  );
}

const FUR = "#ee9440", DARK = "#c96f24", INK = "#2b1720";
export type Pose = "sit" | "sleep" | "peek" | "front";
/** Офер. Everybody is looking for him. */
export function Cat({ pose = "sit", size = 60 }: { pose?: Pose; size?: number }) {
  if (pose === "sleep") return (
    <svg className="cat" viewBox="0 0 120 62" width={size * 2} aria-hidden="true">
      <path d="M12 52Q6 20 48 14q46-6 58 22q6 18-14 20z" fill={FUR} /><path d="M58 13q-3 9 2 16M72 15q-2 9 3 15M86 21q-3 7 1 13" stroke={DARK} strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M96 56q22-2 18-18q-2-7-7-3q4 12-16 14z" fill={DARK} /><path className="breath" d="M10 40l2-19l11 8h11l11-8l2 19q-1 16-19 16T10 40z" fill={FUR} />
      <path d="M17 41q4 3 7 0M31 41q4 3 7 0" stroke={INK} strokeWidth="2" strokeLinecap="round" fill="none" /><path d="M26 46h4l-2 2z" fill="#7b2f2a" /><path d="M23 30v5M28 29v6M33 30v5" stroke={DARK} strokeWidth="2.500" strokeLinecap="round" /><path d="M44 56h34" stroke="#fff3df" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
  if (pose === "peek") return (
    <svg className="cat" viewBox="0 0 84 52" width={size} aria-hidden="true">
      <path d="M12 52Q8 36 13 30L12 6l17 11h26L72 6l-1 24q5 8 1 22z" fill={FUR} /><path d="M16 13l1 11l8-6zM68 13l-1 11l-8-6z" fill="#f7c9a4" /><path d="M42 18v9M34 19l1 7M50 19l-1 7" stroke={DARK} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="29" cy="36" rx="6" ry="6.500" fill="#ffe27a" /><ellipse cx="55" cy="36" rx="6" ry="6.500" fill="#ffe27a" /><ellipse className="pupil" cx="29" cy="36" rx="2.400" ry="5.500" fill={INK} /><ellipse className="pupil" cx="55" cy="36" rx="2.400" ry="5.500" fill={INK} /><path d="M39 44h6l-3 3.500z" fill="#7b2f2a" />
    </svg>
  );
  if (pose === "front") return (
    <svg className="cat" viewBox="0 0 84 100" width={size} aria-hidden="true">
      <path className="tail" d="M62 92q22-4 17-27q-2-8-8-5q5 18-14 20z" fill={DARK} /><path d="M16 96Q12 56 42 52Q72 56 68 96z" fill={FUR} /><path d="M31 96q-2-28 11-30q13 2 11 30z" fill="#fff3df" /><path d="M20 72l8 2M19 82l8 1M64 72l-8 2M65 82l-8 1" stroke={DARK} strokeWidth="4" strokeLinecap="round" />
      <path d="M12 34L11 6l17 11h28L73 6l-1 28q1 25-30 25T12 34z" fill={FUR} /><path d="M16 13l1 11l8-6zM68 13l-1 11l-8-6z" fill="#f7c9a4" /><path d="M42 18v8M34 19l1 6M50 19l-1 6" stroke={DARK} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="29" cy="36" rx="6" ry="6.500" fill="#ffe27a" /><ellipse cx="55" cy="36" rx="6" ry="6.500" fill="#ffe27a" /><ellipse className="pupil" cx="29" cy="36" rx="2.600" ry="5.500" fill={INK} /><ellipse className="pupil" cx="55" cy="36" rx="2.600" ry="5.500" fill={INK} /><path d="M34 48q8-6 16 0q-1 7-8 7t-8-7z" fill="#fff3df" /><path d="M39 45h6l-3 3.500z" fill="#7b2f2a" /><path d="M42 48q-3 5-7 2M42 48q3 5 7 2" stroke={INK} strokeWidth="1.600" fill="none" strokeLinecap="round" />
      <path d="M26 96h14M44 96h14" stroke="#fff3df" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
  return (
    <svg className="cat" viewBox="0 0 74 84" width={size} aria-hidden="true">
      <ellipse cx="38" cy="80" rx="24" ry="3.500" fill="#050918" opacity=".5" /><path className="tail" d="M52 76q22 0 18-22q-2-8-8-4q4 16-14 16z" fill={DARK} />
      <path d="M14 79Q10 46 36 40Q62 46 58 79z" fill={FUR} /><path d="M36 46v9M28 58q8 4 16 0M26 68q10 4 20 0" stroke={DARK} strokeWidth="4.500" strokeLinecap="round" fill="none" />
      <path d="M15 28L13 4l14 9h18L59 4l-2 24q0 18-21 18T15 28z" fill={FUR} /><path d="M36 14v10M28 16l1 7M44 16l-1 7" stroke={DARK} strokeWidth="3.500" strokeLinecap="round" />
    </svg>
  );
}

/** The bus everybody would like to catch. */
export function Bus() {
  return (
    <svg className="bus" viewBox="0 0 236 84" width="236" height="84" aria-hidden="true">
      <path d="M92 18L60 0M104 18L72 0" stroke="#5b6890" strokeWidth="2" /><ellipse cx="118" cy="80" rx="112" ry="3.500" fill="#050918" opacity=".5" />
      <path d="M6 26q0-8 8-8h202q10 0 12 10l5 34q1 10-8 10H14q-8 0-8-8z" fill="#2f6fb5" />
      <path d="M14 26h32v24H14zM52 26h30v24H52zM114 26h30v24h-30zM150 26h30v24h-30z" fill="#ffdf91" /><path d="M88 26h20v24H88zM186 26h14v24h-14z" fill="#ffe9b0" /><path d="M98 26v24M193 26v24" stroke="#2f6fb5" strokeWidth="2" /><path d="M206 28h11l5 22h-16z" fill="#bcd3ee" />
      <g fill="#6b2f1c"><circle cx="28" cy="38" r="5" /><path d="M19 50q1-8 9-8t9 8z" /><circle cx="66" cy="39" r="5" /><path d="M57 50q1-7 9-7t9 7z" /><circle cx="166" cy="38" r="5" /><path d="M157 50q1-8 9-8t9 8z" /></g>
      <path d="M6 53h225l1 13H6z" fill="#ffc53d" /><circle cx="48" cy="72" r="9" fill="#0a1022" /><circle cx="48" cy="72" r="4" fill="#8e9ab8" /><circle cx="176" cy="72" r="9" fill="#0a1022" /><circle cx="176" cy="72" r="4" fill="#8e9ab8" /><circle cx="229" cy="62" r="3" fill="#fff0c4" />
    </svg>
  );
}

/** Doors of one stairwell, each finished to the taste of its owner. */
export function Door({ kind }: { kind: number }) {
  const [wall, leaf, dark] = [["#6d4a33", "#7a2e2b", "#5f2120"], ["#5a4334", "#8b5a34", "#6f4526"], ["#4d5a63", "#4b5f6d", "#3a4b57"], ["#6d4a33", "#2f5d4e", "#234a3d"], ["#6d4a33", "#c0762f", "#9c5c20"]][kind]!;
  return (
    <svg viewBox="0 0 160 290" aria-hidden="true">
      <path d="M4 290V8q0-4 4-4h144q4 0 4 4v282z" fill={wall} /><path d="M16 290V16h128v274z" fill={kind === 4 ? "#ffd268" : "#140d14"} />
      {kind === 4 && <><path d="M16 290V16h128v274z" fill="#ffdf91" /><path d="M16 250h128v40H16z" fill="#e2a24a" /><path d="M80 16v30" stroke="#6b2f1c" strokeWidth="2" /><path d="M62 62l10-18h16l10 18z" fill="#d9623b" /></>}
      <g className="leaf">
        <path d="M18 290V18h124v272z" fill={leaf} />
        {kind === 0 && <g stroke={dark} strokeWidth="2" fill="none">{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M18 ${18 + i * 40}l62 40l62-40M18 ${58 + i * 40}l62-40l62 40`} />)}{[0, 1, 2, 3, 4, 5].flatMap((i) => [18, 80, 142].map((x) => <circle key={`${i}${x}`} cx={x === 18 ? 22 : x === 142 ? 138 : x} cy={(x === 80 ? 18 : 58) + i * 40} r="2.500" fill="#e6b45c" stroke="none" />))}</g>}
        {kind === 1 && <g fill={dark}><path d="M34 40h40v90H34zM86 40h40v90H86zM34 150h40v116H34zM86 150h40v116H86z" /><path d="M38 44h32v82H38zM90 44h32v82H90zM38 154h32v108H38zM90 154h32v108H90z" fill="#a06a3f" /></g>}
        {kind === 2 && <g fill="none" stroke={dark} strokeWidth="3"><path d="M30 32h100v226H30z" /><path d="M30 145h100" /><path d="M42 44l76 90M118 44l-76 90" strokeWidth="2" /></g>}
        {kind === 3 && <g><path d="M36 40h88v70q-44-26-88 0z" fill="#8fb7a6" opacity=".55" /><path d="M58 28v70M80 28v66M102 28v70" stroke={leaf} strokeWidth="4" /><path d="M36 140h88v118H36z" fill={dark} /></g>}
        {kind === 4 && <g><path d="M34 40h92v70H34zM34 130h92v128H34z" fill={dark} /><path d="M40 46h80v58H40zM40 136h80v116H40z" fill="#d18a3f" /></g>}
        <circle cx="80" cy="122" r="5" fill="#e9d6ae" /><circle cx="80" cy="122" r="2.500" fill="#1a1016" /><path d="M120 160h12v28h-12z" fill="#d9b566" /><path d="M108 168h18" stroke="#f2d48c" strokeWidth="5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Key({ gold = false, teeth = 2 }: { gold?: boolean; teeth?: number }) {
  const a = gold ? "#ffc53d" : "#c9cfdb", b = gold ? "#d8931a" : "#8e98ad";
  return (
    <svg className="brass" viewBox="0 0 70 190" width="70" height="190" aria-hidden="true">
      <path d="M35 12a28 28 0 1 1-.1 0zM35 25a15 15 0 1 0 .1 0z" fill={a} fillRule="evenodd" /><path d="M29 64h12v104l-6 8l-6-8z" fill={a} /><path d="M35 64h6v104l-6 8z" fill={b} />
      {Array.from({ length: teeth }, (_, i) => <path key={i} d={`M41 ${122 + i * 17}h${i % 2 ? 11 : 15}v9H41z`} fill={b} />)}<path d="M25 64h20v7H25z" fill={b} />
    </svg>
  );
}

/** Roofs in the first light. The two of them made it to the top. */
export function Roofs() {
  return (
    <svg className="roofs" viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="#e59a86" opacity=".6"><path d="M0 300V170h90v-30h70v60h60V120l30-34l30 34v80h90v-70h120v50h80V90h70v110h110v-60h80V84q24-40 48 0v96h100v-50h90v70h80v-90h60v60h120v-40h92v180z" /></g>
      <g fill="#b9667a" opacity=".75"><path d="M0 300v-80h140v-44h110v60h120v-76h90v90h180v-60h60v-36h50v80h190v-70h130v60h110v-50h90v40h170v86z" /></g>
      <path d="M0 300v-46h1440v46z" fill="#4a2b4d" /><path d="M0 254h1440v7H0z" fill="#6d3f62" />
      <g fill="#4a2b4d"><path d="M150 256v-58h46v58zM143 192h60v9h-60zM1180 256v-74h34v74zM1226 256v-50h34v50zM1174 176h92v9h-92z" /></g>
      <g stroke="#4a2b4d" strokeWidth="4" fill="none"><path d="M330 256V120M300 134h60M304 150h52M308 166h44M1060 256V150M1036 162h48M1040 176h40" /></g>
      <g fill="#ffd98e"><path d="M430 226h12v14h-12zM462 226h12v14h-12zM900 218h12v14h-12zM700 212h12v14h-12zM732 212h12v14h-12zM1330 226h12v14h-12z" /></g>
    </svg>
  );
}
