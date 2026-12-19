// Jalali Date Plugin for Noteriv
// Shows today's Shamsi (Persian) date in the status bar.
// Click it for the full date, or use the command to insert it into the note.

var api = null;
var timer = null;

var LONG_FMT = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric"
});

var SHORT_FMT = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

var LATIN_FMT = new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

function pick(parts, type) {
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].type === type) return parts[i].value;
  }
  return "";
}

// e.g. "۱۴۰۵/۰۹/۲۴"
function shortDate(date) {
  var p = SHORT_FMT.formatToParts(date);
  return pick(p, "year") + "/" + pick(p, "month") + "/" + pick(p, "day");
}

// e.g. "1405/09/24" (Latin digits, good for file names and sorting)
function latinDate(date) {
  var p = LATIN_FMT.formatToParts(date);
  return pick(p, "year") + "/" + pick(p, "month") + "/" + pick(p, "day");
}

// e.g. "سه‌شنبه ۲۴ آذر ۱۴۰۵"
function longDate(date) {
  return LONG_FMT.format(date);
}

function updateStatusBar() {
  if (!api) return;
  var now = new Date();
  api.ui.removeStatusBarItem("jalali-date");
  api.ui.addStatusBarItem({
    id: "jalali-date",
    text: shortDate(now),
    title: longDate(now),
    onClick: function() { showFullDate(); }
  });
}

function showFullDate() {
  if (!api) return;
  var now = new Date();
  api.ui.showNotice(longDate(now) + "  |  " + latinDate(now), 4000);
}

function insertDate(text) {
  if (!api) return;
  if (api.editor && typeof api.editor.insertText === "function") {
    api.editor.insertText(text);
  } else {
    api.ui.showNotice("Insert is not supported by this version of Noteriv.", 3000);
  }
}

// Refresh every minute so the date flips right after midnight
function scheduleRefresh() {
  if (timer) clearInterval(timer);
  timer = setInterval(updateStatusBar, 60 * 1000);
}

module.exports = {
  onLoad: function(pluginApi) {
    api = pluginApi;

    updateStatusBar();
    scheduleRefresh();

    api.ui.addCommand({
      id: "show-jalali-date",
      name: "Jalali Date: Show today's date",
      callback: showFullDate
    });

    api.ui.addCommand({
      id: "insert-jalali-date-long",
      name: "Jalali Date: Insert full date",
      callback: function() { insertDate(longDate(new Date())); }
    });

    api.ui.addCommand({
      id: "insert-jalali-date-short",
      name: "Jalali Date: Insert short date (1405/09/24)",
      callback: function() { insertDate(latinDate(new Date())); }
    });
  },

  onUnload: function() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    api = null;
  }
};
