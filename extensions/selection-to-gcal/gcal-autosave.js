(() => {
  const isClickable = (el) => {
    if (!el || el.disabled) return false;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  };

  const findSaveButton = () => {
    const direct =
      document.querySelector('button[aria-label="Save"]') ||
      document.querySelector('[role="button"][aria-label="Save"]') ||
      document.querySelector('button[data-id="Save"]');
    if (direct && isClickable(direct)) return direct;

    const candidates = document.querySelectorAll('button, [role="button"]');
    for (const el of candidates) {
      if (el.textContent.trim() === "Save" && isClickable(el)) {
        return el;
      }
    }
    return null;
  };

  const run = async () => {
    let shouldSave = false;
    try {
      const res = await browser.runtime.sendMessage({ type: "SHOULD_AUTOSAVE" });
      shouldSave = Boolean(res && res.autoSave);
    } catch {
      return;
    }
    if (!shouldSave) return;

    let clicked = false;
    let observer = null;
    let poll = null;

    const stopWatching = () => {
      if (observer) observer.disconnect();
      if (poll) clearInterval(poll);
    };

    const done = (ok) => {
      stopWatching();
      browser.runtime.sendMessage({ type: "AUTOSAVE_DONE", ok }).catch(() => {});
    };

    const tryClickSave = () => {
      if (clicked) return;
      const btn = findSaveButton();
      if (!btn) return;
      clicked = true;
      stopWatching();
      btn.click();

      // Close immediately once GCal leaves TEMPLATE editor (max 1.2s wait for POST)
      const startHref = location.href;
      const closeDeadline = Date.now() + 1200;
      const waitDone = setInterval(() => {
        if (location.href !== startHref && !/action=TEMPLATE/i.test(location.href)) {
          clearInterval(waitDone);
          setTimeout(() => done(true), 80);
        } else if (Date.now() > closeDeadline) {
          clearInterval(waitDone);
          done(true);
        }
      }, 40);
    };

    observer = new MutationObserver(tryClickSave);
    observer.observe(document.documentElement, { childList: true, subtree: true });

    const deadline = Date.now() + 12000;
    poll = setInterval(() => {
      tryClickSave();
      if (!clicked && Date.now() > deadline) {
        done(false);
      }
    }, 40);

    tryClickSave();
  };

  run();
})();
