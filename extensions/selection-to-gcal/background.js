const MENU_ID = "selection-to-gcal-create";
const DURATION_MINUTES = 30;

// tabId -> { resolve, slot, timer }
const autoSaveTabs = new Map();

const pad2 = (n) => String(n).padStart(2, "0");

const formatGCalLocal = (date) =>
  `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
  `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;

const formatHHMM = (date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

const getNextHalfHourSlot = () => {
  const start = new Date();
  start.setSeconds(0, 0);
  const mins = start.getMinutes();
  const add = mins < 30 ? 30 - mins : 60 - mins;
  start.setMinutes(mins + add);

  const end = new Date(start.getTime() + DURATION_MINUTES * 60 * 1000);
  return { start, end };
};

const cleanupAutoSave = (tabId, result) => {
  const entry = autoSaveTabs.get(tabId);
  if (!entry) return;
  autoSaveTabs.delete(tabId);
  clearTimeout(entry.timer);
  entry.resolve(result);
};

const createCalendarEventSilent = async (rawTitle) => {
  const title = (rawTitle || "").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false };

  const { start, end } = getNextHalfHourSlot();
  const slot = `${formatHHMM(start)}–${formatHHMM(end)}`;
  const dates = `${formatGCalLocal(start)}/${formatGCalLocal(end)}`;
  const url =
    `https://calendar.google.com/calendar/render?action=TEMPLATE` +
    `&text=${encodeURIComponent(title)}` +
    `&dates=${dates}`;

  const tab = await browser.tabs.create({ url, active: false });

  // Hide the helper tab from the tab bar so it never flashes visually
  try {
    if (browser.tabs.hide) {
      await browser.tabs.hide(tab.id);
    }
  } catch {
    // Gracefully fall back to a normal background tab if tabHide is unavailable
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanupAutoSave(tab.id, { ok: false, slot, reason: "timeout" });
      browser.tabs.remove(tab.id).catch(() => {});
    }, 15000);

    autoSaveTabs.set(tab.id, { resolve, slot, timer });
  });
};

browser.tabs.onRemoved.addListener((tabId) => {
  cleanupAutoSave(tabId, { ok: false, reason: "closed" });
});

browser.runtime.onInstalled.addListener(() => {
  browser.contextMenus.removeAll(() => {
    browser.contextMenus.create({
      id: MENU_ID,
      title: "Add to Google Calendar (30m)",
      contexts: ["selection"],
    });
  });
});

browser.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_ID && info.selectionText) {
    createCalendarEventSilent(info.selectionText);
  }
});

browser.runtime.onMessage.addListener((message, sender) => {
  if (!message) return;

  if (message.type === "CREATE_GCAL_EVENT") {
    return createCalendarEventSilent(message.title);
  }

  if (message.type === "SHOULD_AUTOSAVE") {
    const tabId = sender.tab && sender.tab.id;
    return Promise.resolve({ autoSave: Boolean(tabId && autoSaveTabs.has(tabId)) });
  }

  if (message.type === "AUTOSAVE_DONE") {
    const tabId = sender.tab && sender.tab.id;
    if (tabId && autoSaveTabs.has(tabId)) {
      const { slot } = autoSaveTabs.get(tabId);
      cleanupAutoSave(tabId, { ok: Boolean(message.ok), slot });
      if (message.ok) {
        browser.tabs.remove(tabId).catch(() => {});
      }
    }
    return Promise.resolve({ closed: Boolean(message.ok) });
  }
});
