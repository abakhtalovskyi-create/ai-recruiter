import type { BoardRef } from "./common.js";

/**
 * Companies that publish their jobs openly through Greenhouse, Lever or Ashby, in every part
 * of the world. Each one was asked on 2027-01-01 and had digital jobs open. These lists only
 * seed the database: from there an admin adds and switches off boards. "token=Name" where the
 * board does not say the company's name itself.
 */
const LISTS = {
  greenhouse: `
    adyen | affirm | airbnb | airtable | algolia | anthropic | appsflyer | asana | binance | bitpanda | brex | cabify | canonical | carta | celonis |
    chime=Chime | circleci | cloudflare | cockroachlabs | cognite=Cognite | coinbase | collibra | consensys=Consensys | contentful | cultureamp |
    databricks | datacamp | datadog | dataiku | deliveroo=Deliveroo | discord | dropbox | druva | duolingo | ebanx | elastic | epicgames | faire | fastly
    | figma | fireblocks | flexport | flix | gitlab | gocardless | grafanalabs | gusto=Gusto | gympass=Wellhub | hellofresh | hubspotjobs | instacart |
    intercom=Intercom | invisibletech | jetbrains | jfrog | jumia | khanacademy | klaviyo | lattice | launchdarkly | luno | lyft | mirakl | mongodb |
    monzo | mozilla | n26 | netlify | newrelic | okta | okx | payoneer | pinterest | planetscale | purestorage=Everpure | quintoandar=QuintoAndar | reddit
    | riotgames | ripple=Ripple | robinhood | roblox | rubrik=Rubrik | samsara | scaleai | scopely | showpad | smartsheet | sofi | squarespace | stripe |
    sumup | taboola | thetradedesk | tide=Tide | toast | traderepublicbank | trivago | turing | twilio | typeform | vercel | veriff | vtex | wallapop |
    wikimedia | wildlifestudios | wizinc=Wiz | xendit | zscaler`,
  lever: `
    aleph=Aleph | anchorage=Anchorage Digital | bounteous=Bounteous | cin7=Cin7 | contentsquare=Contentsquare | coupa=Coupa | cred=CRED |
    crypto=Crypto.com | ethena=Ethena | extremenetworks=Extreme Networks | finn=FINN | fullscript=Fullscript | hevodata=Hevo Data | ion=ION |
    jumpcloud=JumpCloud | matchgroup=Match Group | meesho=Meesho | metabase=Metabase | mindtickle=Mindtickle | ninjavan=Ninja Van | nium=Nium |
    outreach=Outreach | palantir=Palantir | paytm=Paytm | ro=Ro | swile=Swile | swissborg=SwissBorg | theathletic=The Athletic | toptal=Toptal |
    tryjeeves=Jeeves | veepee=Veepee | veeva=Veeva | zeta=Zeta | zoox=Zoox`,
  ashby: `
    1password=1Password | abridge=Abridge | airbyte=Airbyte | airwallex=Airwallex | alan=Alan | alchemy=Alchemy | anyscale=Anyscale | ashby=Ashby |
    atlan=Atlan | attio=Attio | baseten=Baseten | buffer=Buffer | clerk=Clerk | clickup=ClickUp | cohere=Cohere | crusoe=Crusoe | decagon=Decagon |
    deepl=DeepL | docker=Docker | drata=Drata | dust=Dust | elevenlabs=ElevenLabs | granola=Granola | harvey=Harvey | helsing=Helsing |
    hightouch=Hightouch | hopper=Hopper | incident=incident.io | kraken.com=Kraken | lambda=Lambda | langchain=LangChain | ledger=Ledger |
    lightdash=Lightdash | lightspeed=Lightspeed | linear=Linear | lorikeet=Lorikeet | lovable=Lovable | mapbox=Mapbox | modal=Modal |
    multiverse=Multiverse | n8n=n8n | nabla=Nabla | neon=Neon | nord-security=Nord Security | notion=Notion | openai=OpenAI | opensea=OpenSea |
    oyster=Oyster | paradigm=Paradigm | parloa=Parloa | perplexity=Perplexity | phantom=Phantom | photoroom=Photoroom | plain=Plain | pleo=Pleo |
    poolside=Poolside | posthog=PostHog | preply=Preply | quora=Quora | railway=Railway | ramp=Ramp | relevanceai=Relevance AI | render=Render |
    replit=Replit | resend=Resend | runway=Runway | sanity=Sanity | semgrep=Semgrep | sentry=Sentry | sierra=Sierra | snowflake=Snowflake | snyk=Snyk |
    socket=Socket | strava=Strava | suno=Suno | supabase=Supabase | synthesia=Synthesia | tldraw=tldraw | trm-labs=TRM Labs | uniswap=Uniswap Labs |
    vanta=Vanta | wealthsimple=Wealthsimple | workos=WorkOS | writer=Writer | zapier=Zapier | zip=Zip`,
} as const;
export type BoardSource = keyof typeof LISTS;
export const BOARDS: (BoardRef & { source: BoardSource })[] = (Object.keys(LISTS) as BoardSource[]).flatMap((source) =>
  LISTS[source].split("|").map((x) => { const [board, company] = x.replace(/\s+/g, " ").trim().split("="); return { source, board: board!, ...(company && { company }) }; }));
export const isBoardSource = (s: unknown): s is BoardSource => typeof s === "string" && Object.hasOwn(LISTS, s);
