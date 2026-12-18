import { el, render } from "./element.ts";

function head() {
  return el(
    "head",
    {},
    el("meta", { charset: "utf-8" }),
    el("meta", {
      name: "viewport",
      content: "width=device-width, initial-scale=1, viewport-fit=cover",
    }),
    el("meta", { name: "theme-color", content: "#14171b" }),
    el("title", {}, "weightomo"),
    el("link", { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }),
    el("link", { rel: "stylesheet", href: "/main.css" }),
    el("link", { rel: "stylesheet", href: "/stats.css" }),
    el("link", { rel: "stylesheet", href: "/analytics.css" }),
    el("link", { rel: "stylesheet", href: "/wide.css" }),
    el("script", { type: "module", src: "/web/menu.js" }),
    el("script", { type: "module", src: "/web/main.js" }),
  );
}

function sectionMenuGroup() {
  return el(
    "section",
    {
      class: "menuGroup",
      "aria-labelledby": "journalHeading",
      "data-requires-journal": "",
      hidden: "",
    },
    el("h2", { id: "journalHeading" }, "Journal"),
    " ",
    el("button", { type: "button", "data-action": "foodEditor" }, "Log food"),
    " ",
    el("button", { type: "button", "data-action": "weight" }, "Weigh in"),
    " ",
    el("button", { type: "button", "data-action": "checkin" }, "Check in"),
    " ",
    el("button", { type: "button", "data-action": "notes" }, "Saved ChatGPT notes"),
    " ",
    el("button", { type: "button", "data-action": "goal" }, "Monthly weight goal"),
    " ",
    el("button", { type: "button", "data-action": "sync" }, "Bring entries from chat"),
    " ",
    el("button", { type: "button", "data-action": "review" }, "Ask for a weekly review"),
    " ",
    el("button", { type: "button", "data-action": "refresh" }, "Refresh journal"),
  );
}

function divSettingsMenu() {
  return el(
    "div",
    {
      id: "settingsMenu",
      class: "settingsMenu",
      "aria-label": "Main menu",
      role: "region",
      hidden: "",
    },
    el(
      "section",
      { class: "menuGroup accountGroup", "aria-labelledby": "accountHeading" },
      el("h2", { id: "accountHeading" }, "Account"),
      " ",
      el("span", { id: "accountStatus", role: "status" }, "Checking account…"),
      " ",
      el("a", { id: "accountAction", target: "_top", hidden: "" }),
    ),
    " ",
    el(
      "section",
      {
        class: "menuGroup",
        "aria-labelledby": "viewsHeading",
        "data-requires-journal": "",
        hidden: "",
      },
      el("h2", { id: "viewsHeading" }, "Views"),
      " ",
      el("button", { type: "button", "data-tab": "day" }, "Day"),
      " ",
      el("button", { type: "button", "data-tab": "week" }, "Week"),
      " ",
      el("button", { type: "button", "data-tab": "month" }, "Month"),
      " ",
      el("button", { type: "button", "data-action": "goToDate" }, "Go to date"),
    ),
    " ",
    el(
      "section",
      {
        class: "menuGroup",
        "aria-labelledby": "statsHeading",
        "data-requires-journal": "",
        hidden: "",
      },
      el("h2", { id: "statsHeading" }, "Statistics"),
      " ",
      el("button", { type: "button", id: "statsTab", "data-period": "week" }, "Weekly statistics"),
      " ",
      el("button", { type: "button", "data-period": "month" }, "Monthly statistics"),
    ),
    " ",
    sectionMenuGroup(),
    " ",
    el(
      "section",
      { class: "menuGroup settingsAppearance", "aria-labelledby": "appearanceHeading" },
      el("h2", { id: "appearanceHeading" }, "Appearance"),
      " ",
      el(
        "label",
        { class: "themeControl" },
        el("span", {}, "Dark mode"),
        el("input", { id: "darkMode", type: "checkbox", role: "switch", checked: "" }),
        " ",
        el("span", { class: "switchTrack", "aria-hidden": "true" }, el("i")),
      ),
    ),
  );
}

function header() {
  return el(
    "header",
    {},
    el(
      "h1",
      {},
      el("img", {
        class: "wordmark",
        src: "/wordmark.svg",
        width: "300",
        height: "54",
        alt: "weightomo",
      }),
    ),
    " ",
    el(
      "div",
      { class: "headerTools" },
      el(
        "div",
        { class: "menuWrap" },
        el(
          "button",
          {
            type: "button",
            class: "menuButton",
            id: "menuToggle",
            "aria-label": "Main menu",
            "aria-expanded": "false",
            "aria-controls": "settingsMenu",
          },
          el("span", { id: "currentView", hidden: "" }, "Day"),
          " ",
          el(
            "svg",
            {
              viewBox: "0 0 24 24",
              width: "22",
              height: "22",
              fill: "none",
              stroke: "currentColor",
              "stroke-width": "1.8",
              "stroke-linecap": "round",
              "aria-hidden": "true",
            },
            el("path", { d: "M4 6.5h16M4 12h16M4 17.5h16" }),
          ),
        ),
        " ",
        divSettingsMenu(),
      ),
    ),
  );
}

export function indexPage() {
  return (
    "<!doctype html>\n" +
    render(
      el(
        "html",
        { lang: "en" },
        head(),
        el(
          "body",
          {},
          el(
            "main",
            { class: "shell journal" },
            el(
              "article",
              { class: "face" },
              header(),
              " ",
              el(
                "div",
                { class: "page" },
                el(
                  "div",
                  { id: "picker", hidden: "" },
                  el("div", {
                    id: "reel",
                    role: "group",
                    "aria-label": "Scroll to choose a date",
                    tabindex: "0",
                  }),
                ),
                " ",
                el(
                  "div",
                  { id: "content" },
                  el("p", { role: "status", class: "empty" }, "Loading your journal…"),
                ),
              ),
            ),
          ),
          " ",
          el(
            "dialog",
            { id: "sheet", "aria-labelledby": "sheetTitle" },
            el(
              "div",
              { class: "sheetHead" },
              el("h2", { id: "sheetTitle" }),
              " ",
              el("button", { id: "close", type: "button", "aria-label": "Close dialog" }, "×"),
            ),
            " ",
            el("div", { id: "sheetContent" }),
            " ",
            el("p", { id: "saveStatus", role: "status", class: "quiet", hidden: "" }),
          ),
        ),
      ),
    ) +
    "\n"
  );
}
