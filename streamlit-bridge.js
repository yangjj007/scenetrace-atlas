/* The standalone exhibition and Streamlit component share one frontend. */
(() => {
  if (window.parent === window) return;

  // A virtual component may use a remote base URL for its pictures and scripts.
  // Keep section links within the currently mounted exhibit.
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    const target = link && document.getElementById(link.getAttribute("href").slice(1));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ block: "start" });
  });

  function send(type, details = {}) {
    window.parent.postMessage({ isStreamlitMessage: true, type, ...details }, "*");
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data?.type !== "streamlit:render") return;
    // The host owns the viewport height. Measuring the two-screen document
    // and sending its height upstream would make viewport units grow recursively.
    document.documentElement.classList.add("streamlit-mounted");
    if (event.data.args?.manifest) window.SCENETRACE_DATA = event.data.args.manifest;
  });
  send("streamlit:componentReady", { apiVersion: 1 });
})();
