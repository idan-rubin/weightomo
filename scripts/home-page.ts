import { el, render } from "./element.ts";

function head() {
  return el(
    "head",
    {},
    el("meta", { charset: "utf-8" }),
    el("meta", {
      name: "viewport",
      content: "width=device-width,initial-scale=1,viewport-fit=cover",
    }),
    el("meta", { name: "theme-color", content: "#14171b" }),
    el("meta", {
      name: "description",
      content:
        "A personal weight journal for your ChatGPT conversation. Revisit your meals, activity, and feedback by day, week, or month.",
    }),
    el("title", {}, "weightomo · Your weight journal"),
    el("link", { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }),
    el("link", { rel: "stylesheet", href: "/main.css" }),
    el("link", { rel: "stylesheet", href: "/home.css" }),
    el("link", { rel: "stylesheet", href: "/wide.css" }),
    el("script", { type: "module", src: "/web/home.js" }),
  );
}

function sectionJournalEmpty() {
  return el(
    "section",
    { class: "journal-empty public-welcome", "aria-labelledby": "welcome-title" },
    el("div", { class: "journal-welcome-art", "aria-hidden": "true" }),
    " ",
    el("h1", { id: "welcome-title" }, "Your weight journal,", el("br"), "one day at a time."),
    " ",
    el(
      "p",
      {},
      "\n            Log what you eat in ChatGPT. Come back to your meals, activity and saved feedback, all\n            in one place.\n          ",
    ),
    " ",
    el(
      "div",
      { class: "entryActions" },
      el("a", { class: "pill primary", href: "/journal", target: "_top" }, "Open my journal"),
    ),
    " ",
    el("small", {}, "Sign in with ChatGPT to see your private entries."),
  );
}

export function homePage() {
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
            { class: "shell front" },
            el(
              "article",
              { class: "face" },
              el(
                "header",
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
              sectionJournalEmpty(),
            ),
          ),
        ),
      ),
    ) +
    "\n"
  );
}
