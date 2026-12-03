// Applies the saved (or system) theme and language before first paint to
// avoid a flash of the wrong theme. Loaded as an external script so the
// Content-Security-Policy does not need to allow inline code.
(function () {
  var root = document.documentElement;
  var theme = null;
  var locale = null;
  try {
    var prefs = JSON.parse(localStorage.getItem("signature-studio:prefs") || "{}");
    if (prefs.theme === "light" || prefs.theme === "dark") theme = prefs.theme;
    if (prefs.locale === "en" || prefs.locale === "tr") locale = prefs.locale;
  } catch {
    /* storage unavailable */
  }
  if (!theme) {
    try {
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {
      theme = "light";
    }
  }
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
  if (locale) root.setAttribute("lang", locale);
})();
