import type { BoardRef } from "./common.js";

/**
 * Companies that publish their jobs openly through Greenhouse, Lever, Ashby, Recruitee,
 * Teamtailor or Workable, in every part of the world. Each one answered on 2027-01-01 or 02.
 * SmartRecruiters is left out: robots.txt of its API turns away everybody but LinkedIn. These lists only
 * seed the database: from there an admin adds and switches off boards. "token=Name" where the
 * board does not say the company's name itself.
 */
const LISTS = {
  greenhouse: `
    adyen | affirm | airbnb | airtable | algolia | anthropic | appflame=Appflame | appsflyer | asana | axonius | betsson=Betsson | binance | bitpanda | boosta | brex | buildkite |
    c6bank | cabify | canonical | careem | carta | catawiki | catonetworks | celonis | checkr=Checkr | chime=Chime | circleci | clara=Clara | cleo=Cleo |
    cloudflare | cockroachlabs | cognite=Cognite | coherentsolutions=Coherent Solutions | coinbase | collibra | commercetools | consensys=Consensys | contentful | coupang | cultureamp |
    databricks | datacamp | datadog | dataiku | deliveroo=Deliveroo | discord | dropbox | druva | duolingo | ebanx | ebury | elastic | epicgames |
    faire | fastly | figma | fireblocks | flexport | flipdish | flix | gitlab | glance | gocardless | gostudent | grafanalabs | graphcore |
    gusto=Gusto | gympass=Wellhub | hellofresh | highradius | hubspotjobs | inmobi=InMobi | instacart | intercom=Intercom | invisibletech |
    isaraerospace=Isar Aerospace | isomorphiclabs | ivalua | jetbrains | jfrog | jumia | khanacademy | klaviyo | lattice | launchdarkly | luno |
    lyft | mercury=Mercury | mirakl | mongodb | moniepoint | monzo | mozilla | n26 | netlify | newrelic | nix=N-iX | observeai | okta | okx | orcasecurity | oura=Oura |
    payoneer | paypay | pinterest | planetscale | purestorage=Everpure | quintoandar=QuintoAndar | raisin | reddit | refurbed | relex | riotgames |
    ripple=Ripple | riskified | robinhood | roblox | rocketlab=Rocket Lab | rubrik=Rubrik | samsara | scaleai | scopely | shifttechnology | showpad |
    similarweb | smartsheet | sofi | solarisbank | squarespace | stabilityai | stone=Stone | storyblok | stripe | sumologic=Sumo Logic | sumup | taboola | tamara |
    thetradedesk | thunes | tide=Tide | tines | toast | traderepublicbank | trivago | truecaller | trustpilot=Trustpilot | turing | twilio |
    typeform | vercel | veriff | via | vtex | wallapop | wikimedia | wildlifestudios | wizinc=Wiz | wolt=Wolt | xendit | yotpo | zscaler`,
  lever: `
    airslate=airSlate | ajax=Ajax Systems | aleph=Aleph | anchorage=Anchorage Digital | blablacar=BlaBlaCar | bounteous=Bounteous | cin7=Cin7 |
    contentsquare=Contentsquare | coupa=Coupa | cred=CRED | crytek=Crytek | crypto=Crypto.com | despegar=Despegar | eleks=ELEKS | ethena=Ethena |
    extremenetworks=Extreme Networks | farfetch=Farfetch | finn=FINN | fullscript=Fullscript | hevodata=Hevo Data | ion=ION |
    jobandtalent=Job&Talent | jumpcloud=JumpCloud | kavak=Kavak | kyivstar=Kyivstar | malt=Malt | matchgroup=Match Group | meesho=Meesho | metabase=Metabase |
    mindtickle=Mindtickle | ninjavan=Ninja Van | nium=Nium | offchainlabs=Offchain Labs | omnisend=Omnisend | outreach=Outreach | palantir=Palantir |
    paytm=Paytm | people-ai=People.ai | provectus=Provectus | ro=Ro | superside=Superside | swile=Swile | swissborg=SwissBorg | theathletic=The Athletic | toptal=Toptal | tryjeeves=Jeeves | unlimit=Unlimit |
    veepee=Veepee | veeva=Veeva | vestiairecollective=Vestiaire Collective | walkme=WalkMe | younited=Younited | zeta=Zeta | zoox=Zoox | zopa=Zopa`,
  ashby: `
    1password=1Password | abridge=Abridge | addi=Addi | airbyte=Airbyte | airwallex=Airwallex | alan=Alan | alchemy=Alchemy | anyscale=Anyscale |
    ashby=Ashby | atlan=Atlan | attio=Attio | babbel=Babbel | backmarket=Back Market | baseten=Baseten | beamery=Beamery | buffer=Buffer |
    clerk=Clerk | clickhouse=ClickHouse | clickup=ClickUp | cognition=Cognition | cohere=Cohere | crusoe=Crusoe | decagon=Decagon | deepl=DeepL | docker=Docker | docplanner=Docplanner |
    doctolib=Doctolib | drata=Drata | dust=Dust | elevenlabs=ElevenLabs | enpal=Enpal | faculty=Faculty | genesis=Genesis AI |
    getyourguide=GetYourGuide | granola=Granola | halter=Halter | harvey=Harvey | helpscout=Help Scout | helsing=Helsing | hightouch=Hightouch |
    hopper=Hopper | hostinger=Hostinger | ideals=Ideals | incident=incident.io | kissmyapps=Kiss My Apps | kraken.com=Kraken | kueski=Kueski | lambda=Lambda | langchain=LangChain |
    ledger=Ledger | legora=Legora | lemlist=lemlist | lemon-io=Lemon.io | lemonade=Lemonade | lightdash=Lightdash | lightspeed=Lightspeed | lightspeedhq=Lightspeed | linear=Linear |
    lorikeet=Lorikeet | lovable=Lovable | mapbox=Mapbox | marshmallow=Marshmallow | modal=Modal | mollie=Mollie | moneybox=Moneybox |
    multiverse=Multiverse | mural=Mural | n8n=n8n | nabla=Nabla | neon=Neon | nord-security=Nord Security | notion=Notion | nubank=Nubank |
    oaknorth=OakNorth | openai=OpenAI | opensea=OpenSea | owkin=Owkin | oyster=Oyster | paradigm=Paradigm | parloa=Parloa | pennylane=Pennylane |
    perplexity=Perplexity | phantom=Phantom | photoroom=Photoroom | plaid=Plaid | plain=Plain | playson=Playson | pleo=Pleo | poolside=Poolside | posthog=PostHog | preply=Preply |
    qonto=Qonto | quantexa=Quantexa | quora=Quora | railway=Railway | ramp=Ramp | readdle=Readdle | relevanceai=Relevance AI | render=Render |
    replit=Replit | resend=Resend | revenuecat=RevenueCat | restream=Restream | rohlik=Rohlik Group | runway=Runway | sanity=Sanity | semgrep=Semgrep | sentry=Sentry |
    sierra=Sierra | snowflake=Snowflake | snyk=Snyk | socket=Socket | solidgate=Solidgate | sorare=Sorare | strava=Strava | suno=Suno | supabase=Supabase |
    supercell=Supercell | surfshark=Surfshark | swarmer=Swarmer | synthesia=Synthesia | temporal=Temporal | thndr=Thndr | thought-machine=Thought Machine | tldraw=tldraw |
    toogoodtogo=Too Good To Go | trainline=Trainline | trm-labs=TRM Labs | truelayer=TrueLayer | trustly=Trustly | uipath=UiPath |
    uniswap=Uniswap Labs | universe=Universe Group | vanta=Vanta | voodoo=Voodoo | wayflyer=Wayflyer | wayve=Wayve | wealthsimple=Wealthsimple | webflow=Webflow | workhuman=Workhuman |
    workos=WorkOS | writer=Writer | xero=Xero | zapier=Zapier | zego=Zego | zip=Zip`,
  recruitee: `
    brainstack=Brainstack | clario=Clario | didglobal=DID Global | eleken=Eleken | intelic=Intelic | miaplaza=Miaplaza | opentag=OpenTag | precoroinc=Precoro`,
  teamtailor: `
    cigames=CI Games | everymatrix=EveryMatrix | utorg=Utorg`,
  workable: `
    devpro=Dev.Pro | flosum=Flosum | globaldevgroup=Globaldev Group | intellectsoft=Intellectsoft | laba=Laba Group | labelyourdata=Label Your Data |
    monterail=Monterail | netguru=Netguru | supportyourapp=SupportYourApp | symphony-solutions=Symphony Solutions`,
} as const;
export type BoardSource = keyof typeof LISTS;
export const BOARD_SOURCES = Object.keys(LISTS) as BoardSource[];
export const BOARDS: (BoardRef & { source: BoardSource })[] = BOARD_SOURCES.flatMap((source) =>
  LISTS[source].split("|").map((x) => { const [board, company] = x.replace(/\s+/g, " ").trim().split("="); return { source, board: board!, ...(company && { company }) }; }));
export const isBoardSource = (s: unknown): s is BoardSource => typeof s === "string" && Object.hasOwn(LISTS, s);
