/** Puts another site in this page's place, so that Back skips this page. */
export function implementation({ root }) {
  return {
    leavePage() {
      root.ownerDocument.defaultView.location.replace('https://www.wikipedia.org/');
      return true;
    },
  };
}
