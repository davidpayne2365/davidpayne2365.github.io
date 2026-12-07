// City map overlay for skyforge-flatlands city worlds.
//
// Shows the whole city from above with a live "you are here" marker.
// Mounted by main.js only when the active world is a city world.
//
//   import('./citymap.js').then((m) => m.install({ getPos: () => player.pos }));

const SIZE = { maxW: 92, maxH: 78 };   // vw / vh

export function install({ getPos, base = "public/cities/evansville/" } = {}) {
  if (document.getElementById("citymap-btn")) return;

  const style = document.createElement("style");
  style.textContent = `
    #citymap-btn { position: fixed; right: 14px; bottom: 190px; width: 52px; height: 52px;
      border-radius: 50%; border: 1px solid rgba(255,255,255,.22);
      background: rgba(20,28,34,.72); color: #eaf2f6; font-size: 22px; line-height: 1;
      display: grid; place-items: center; z-index: 40; backdrop-filter: blur(6px); }
    #citymap-btn:active { transform: scale(.94); }
    #citymap { position: fixed; inset: 0; z-index: 60; display: none;
      background: rgba(8,12,16,.9); padding: 16px; box-sizing: border-box; }
    #citymap.on { display: grid; place-items: center; }
    #citymap-wrap { position: relative; line-height: 0; max-width: 100%; max-height: 100%; }
    #citymap-wrap img { max-width: ${SIZE.maxW}vw; max-height: ${SIZE.maxH}vh;
      width: auto; height: auto; border-radius: 10px; border: 1px solid rgba(255,255,255,.16); }
    #citymap-dot { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px;
      border-radius: 50%; background: #ff3b30; box-shadow: 0 0 0 2px #fff, 0 0 10px #ff3b30; }
    #citymap-north { position: absolute; top: 6px; right: 8px; color: #fff; font: 12px monospace; }
    #citymap-close { position: fixed; top: 14px; right: 14px; width: 44px; height: 44px;
      border-radius: 50%; border: 1px solid rgba(255,255,255,.22);
      background: rgba(20,28,34,.8); color: #fff; font-size: 18px; z-index: 61; }
    #citymap-label { position: fixed; bottom: 16px; left: 0; right: 0; text-align: center;
      color: #cfdae2; font: 12px ui-monospace, monospace; }
  `;
  document.head.appendChild(style);

  const btn = document.createElement("button");
  btn.id = "citymap-btn";
  btn.type = "button";
  btn.textContent = "🗺";
  btn.setAttribute("aria-label", "City map");

  const overlay = document.createElement("div");
  overlay.id = "citymap";
  overlay.innerHTML =
    '<div id="citymap-wrap"><img id="citymap-img" alt="Evansville map">' +
    '<div id="citymap-dot"></div><div id="citymap-north">N</div></div>' +
    '<button id="citymap-close" type="button" aria-label="Close">✕</button>' +
    '<div id="citymap-label"></div>';

  document.body.appendChild(btn);
  document.body.appendChild(overlay);

  const img = overlay.querySelector("#citymap-img");
  const dot = overlay.querySelector("#citymap-dot");
  const label = overlay.querySelector("#citymap-label");
  let bounds = null;
  let timer = null;

  function place() {
    if (!bounds || !getPos) return;
    const p = getPos();
    const W = bounds[2] - bounds[0];
    const H = bounds[3] - bounds[1];
    const x = ((p.x - bounds[0]) / W) * 100;
    const y = ((p.z - bounds[1]) / H) * 100;
    dot.style.left = Math.max(0, Math.min(100, x)) + "%";
    dot.style.top = Math.max(0, Math.min(100, y)) + "%";
    label.textContent =
      `${CITY_LABEL} · x ${p.x.toFixed(0)} z ${p.z.toFixed(0)} · height ${p.y.toFixed(0)}`;
  }

  let CITY_LABEL = "Evansville, Indiana";

  function open() {
    overlay.classList.add("on");
    place();
    clearInterval(timer);
    timer = setInterval(place, 400);
  }
  function close() {
    overlay.classList.remove("on");
    clearInterval(timer);
  }

  btn.addEventListener("click", open);
  overlay.querySelector("#citymap-close").addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      overlay.classList.contains("on") ? close() : open();
    } else if (e.key === "Escape") close();
  });

  fetch(base + "city.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((man) => {
      if (!man) return;
      bounds = man.blockBounds;
      if (man.name) CITY_LABEL = man.name + ", Indiana";
      img.src = base + "map.png";
    })
    .catch(() => { /* map is optional; button just does nothing */ });
}
