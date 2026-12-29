(() => {
  const account = document.querySelector(".account-link");
  let signedIn = false;
  let request;
  async function refresh() {
    request?.abort();
    const current = (request = new AbortController());
    const timer = setTimeout(() => current.abort(), 6000);
    try {
      const response = await fetch("/api/v1/me", {
        cache: "no-store",
        signal: current.signal,
      });
      if (request !== current) return;
      if (response.ok || response.status === 401) signedIn = response.ok;
    } catch {
      // Leave the standard login path available during network errors.
    } finally {
      clearTimeout(timer);
      if (request === current) {
        account.textContent = signedIn ? "My profile" : "Sign in";
        document
          .querySelectorAll("[data-start]")
          .forEach(
            (b) => (b.textContent = signedIn ? "Dashboard" : "Start planning"),
          );
        document.body.classList.add("session-ready");
      }
    }
  }
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest(".account-link,[data-start]");
      if (!signedIn || !button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign(button === account ? "/dashboard#profile" : "/dashboard");
    },
    true,
  );
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refresh();
  });
  window.addEventListener("focus", refresh);
  refresh();
})();
