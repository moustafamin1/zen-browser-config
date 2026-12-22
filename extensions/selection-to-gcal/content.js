(() => {
  const isEditable = (el) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    return Boolean(el.isContentEditable);
  };

  const getCleanSelection = () => {
    const sel = window.getSelection();
    if (!sel) return "";
    return sel.toString().replace(/\s+/g, " ").trim();
  };

  const getTickTickActiveTaskTitle = () => {
    if (!/(^|\.)ticktick\.com$/i.test(location.hostname)) return "";

    const active =
      document.querySelector(".task.active") ||
      document.querySelector(".task.selected") ||
      document.querySelector('[class*="taskItemWrapper"].active');

    if (active) {
      const titleEl = active.querySelector(
        ".t-title, .task-title, .title, [class*='task-title'], [class*='title-inner']"
      );
      if (titleEl) {
        const text = titleEl.textContent.replace(/\s+/g, " ").trim();
        if (text) return text;
      }

      const inner = active.querySelector(".task-inner, .t-inner") || active;
      const clone = inner.cloneNode(true);
      clone
        .querySelectorAll(
          ".t-check, .check-toggle, .t-menu-toggle, .t-right, .t-date, .t-list, .t-tags, .t-sort, " +
            "[data-dbl-ignore='true'], [class*='date'], [class*='project'], [class*='tag'], " +
            "[class*='menu'], [class*='meta'], [class*='right'], [class*='icon'], svg, button"
        )
        .forEach((n) => n.remove());

      const text = clone.textContent.replace(/\s+/g, " ").trim();
      if (text) return text;
    }

    // Fallback: TickTick list header bar (header.tl-bar / #project-name-bar)
    const headerBar =
      document.querySelector("header.tl-bar #project-name-bar") ||
      document.querySelector("header.tl-bar .tl-bar-project-name") ||
      document.querySelector("header.tl-bar");
    if (headerBar) {
      const clone = headerBar.cloneNode(true);
      clone
        .querySelectorAll("button, svg, [class*='menu'], [class*='icon']")
        .forEach((n) => n.remove());
      return clone.textContent.replace(/\s+/g, " ").trim();
    }

    return "";
  };

  const showToast = (message) => {
    const id = "__selection_to_gcal_toast__";
    const existing = document.getElementById(id);
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = id;
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      padding: "8px 12px",
      borderRadius: "8px",
      background: "#1f1f23",
      color: "#f4f4f5",
      border: "1px solid rgba(255,255,255,0.14)",
      boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
      fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
      fontSize: "12px",
      lineHeight: "1.3",
      pointerEvents: "none",
      opacity: "0",
      transition: "opacity 120ms ease",
    });

    (document.body || document.documentElement).appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity = "1";
    });
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 180);
    }, 1800);
  };

  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.code !== "KeyA" && e.key.toLowerCase() !== "a") return;
      if (e.repeat) return;

      const editable = isEditable(e.target) || isEditable(document.activeElement);
      const isTickTick = /(^|\.)ticktick\.com$/i.test(location.hostname);

      if (editable) {
        if (isTickTick) {
          console.info("[selection-to-gcal] Ignored Ctrl+A inside editable element:", document.activeElement);
        }
        return;
      }

      const title = getCleanSelection() || getTickTickActiveTaskTitle();
      if (!title) {
        if (isTickTick) {
          console.info("[selection-to-gcal] Ctrl+A pressed, no selection or active task found.");
          showToast("GCal: no task selected");
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      showToast("Adding to Google Calendar…");

      browser.runtime
        .sendMessage({ type: "CREATE_GCAL_EVENT", title })
        .then((res) => {
          if (res && res.ok) {
            showToast(`Added to GCal: ${res.slot}`);
          } else {
            showToast("GCal: failed to auto-save");
          }
        })
        .catch((err) => {
          console.error("[selection-to-gcal] sendMessage failed:", err);
          showToast("GCal: extension error (check console)");
        });
    },
    true
  );
})();
