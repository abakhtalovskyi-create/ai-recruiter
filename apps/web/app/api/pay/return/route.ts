/**
 * Where the bank sends the person back, usually with a POST from its own site. The session cookie
 * does not travel with such a request, so nothing is decided here: a 303 turns it into a plain visit.
 */
const back = (req: Request) => {
  const order = new URL(req.url).searchParams.get("order") ?? "", ok = /^air-[\w-]{5,60}$/.test(order);
  return new Response(null, { status: 303, headers: { location: `/app/billing${ok ? `?order=${order}` : ""}` } });
};
export const GET = back, POST = back;
