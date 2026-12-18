// Progressive enhancement only: smooth-scroll anchors + accessible tabs.
// No analytics, no trackers, no cookies, no network calls.
// Without JS every tab panel stays visible, stacked.
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener("click", (e) => {
    const target = document.querySelector(a.getAttribute("href"));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth" });
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }
  });
});

// WAI-ARIA tabs pattern: roving tabindex, arrow/Home/End keys,
// automatic activation. Deep links: #lessons-crypto etc. select a tab.
document.querySelectorAll("[data-tabs]").forEach((root) => {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  function select(tab, focus) {
    tabs.forEach((t, i) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      if (panels[i]) panels[i].hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab, false));
    tab.addEventListener("keydown", (e) => {
      const last = tabs.length - 1;
      let next = null;
      if (e.key === "ArrowRight") next = tabs[i === last ? 0 : i + 1];
      else if (e.key === "ArrowLeft") next = tabs[i === 0 ? last : i - 1];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[last];
      if (next) { e.preventDefault(); select(next, true); }
    });
  });
  const wanted = tabs.find((t) => "#lessons-" + t.id.replace("tab-", "") === location.hash);
  select(wanted || tabs[0], false);
});
