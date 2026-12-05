/* The standalone exhibition and Streamlit component share one frontend. */
(() => {
  if (window.parent === window) return;
  let connected = false;
  let previousHeight = 0;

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

  function reportHeight() {
    if (!connected) return;
    const body = document.body;
    const height = Math.ceil(Math.max(body.offsetHeight, body.scrollHeight));
    if (height > 0 && height !== previousHeight) {
      previousHeight = height;
      send("streamlit:setFrameHeight", { height });
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data?.type !== "streamlit:render") return;
    connected = true;
    if (event.data.args?.manifest) window.SCENETRACE_DATA = event.data.args.manifest;
    reportHeight();
  });
  new ResizeObserver(reportHeight).observe(document.body);
  window.addEventListener("load", reportHeight);
  send("streamlit:componentReady", { apiVersion: 1 });
})();
