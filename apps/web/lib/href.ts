export const jobHref = (id: string) => `/app/jobs/${encodeURIComponent(id)}`;
/** The person looks for acquaintances themselves, in their own account: we read nothing there. */
export const lookUp = (company: string) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(company)}`;
