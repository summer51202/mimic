/**
 * Takes `quick=1` out of the address when the record dialog closes. Only the address changes: asking the router for the
 * page again would end on the offline page without a connection. The null state lets Next keep its own history entry in step.
 */
export function clearQuickExpense() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("quick") !== "1") return;
  url.searchParams.delete("quick");
  url.searchParams.delete("entry");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}
