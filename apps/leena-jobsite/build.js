// Pre-render the presentation so each page works as a standalone local URL.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { studies, guards, team } from "./data.js";
import { buildSync } from "esbuild";
buildSync({
  entryPoints: ["scene.js"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "public/scene.js",
});
const view = (name) => readFileSync("views/" + name + ".html", "utf8");
const icon = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="/icons.svg#' +
  name +
  '"/></svg>';
const source = (page, label) =>
  '<a class="textlink source" target="_blank" rel="noopener" href="/report.pdf#page=' +
  page +
  '">' +
  icon("file-text") +
  label +
  icon("arrow-up-right") +
  "</a>";
const pages = [
  ["", "Overview", "Construction robotics", ""],
  ["prototypes", "Prototypes", "Two robots. Two roles.", "Design archive"],
  ["workspace", "Workspace", "Robot workspace.", "Browser simulation"],
  ["engineering", "Engineering", "Motion & safety.", "ROS 2 Humble"],
  ["research", "Research", "Test results.", "Experimental evidence"],
  ["team", "Team", "Project team.", "2026–2027"],
];
const navigationPages = [
  ...pages,
  ["gallery", "Gallery", "The project, in pictures.", "Photos & video"],
];
function title(heading, label, key) {
  return (
    '<div class="leadrow"><div><div class="kicker"><i></i>' +
    label +
    "</div><h1>" +
    heading.slice(0, -1) +
    "<span>.</span></h1></div>" +
    (key === "workspace"
      ? '<a class="textlink" href="/engineering/">How the guards work ' +
        icon("arrow-up-right") +
        "</a>"
      : key === "gallery"
        ? '<a class="textlink" href="/prototypes/">Explore the designs ' + icon("arrow-up-right") + "</a>"
        : source(
          { prototypes: 18, engineering: 25, research: 41, team: 1 }[key],
          "Project report",
        )) +
    "</div>"
  );
}
const resources = [
  [
    "prototypes",
    "assembly.png",
    "Prototype archive",
    "See the assembled platform and inspect the CAD drawings.",
  ],
  [
    "engineering",
    "map.png",
    "Motion & safety",
    "Follow a motion command through the ROS 2 safety checks.",
  ],
  [
    "research",
    "isaac.png",
    "Test results",
    "Compare the recorded simulator runs and structural studies.",
  ],
];
const guide =
  '<div class="container guide">' +
  resources
    .map(
      ([url, img, title, copy]) =>
        '<a href="/' +
        url +
        '/"><img loading="lazy" src="/' +
        img +
        '" alt=""><div><h2>' +
        title +
        " " +
        icon("arrow-up-right") +
        "</h2><p>" +
        copy +
        "</p></div></a>",
    )
    .join("") +
  "</div>";
const research = studies
  .map(
    ({
      name,
      id,
      heading,
      copy,
      columns,
      rows,
      note,
      page,
      ref,
      image,
      alt,
      caption,
    }) => `<article class="study" id="${id}" data-title="${name}">
<div><div class="eyebrow">${ref}</div><h2>${heading}</h2><p>${copy}</p>
<table><thead><tr>${columns.map((c) => '<th scope="col">' + c + "</th>").join("")}</tr></thead><tbody>
${rows
  .map(
    (row) =>
      '<tr><th scope="row">' +
      row[0] +
      "</th>" +
      row
        .slice(1)
        .map((x) => "<td>" + x + "</td>")
        .join("") +
      "</tr>",
  )
  .join("")}</tbody></table>
<div class="study-actions">${source(page, ref)}<button class="textlink export">${icon("arrow-down")} Export CSV</button></div></div>
<div><figure><a href="/${image}" target="_blank" rel="noopener"><img src="/${image}" alt="${alt}"></a><figcaption>${caption} ${icon("arrow-up-right")}</figcaption></figure><p class="note">${note}</p></div>
</article>`,
  )
  .join("");
const guardList = guards
  .map(
    ([title, rule, description, page, ref], i) =>
      `<div class="guard"><button aria-expanded="${!i}" aria-controls="stage${i}"><b>0${i + 1}</b>${title} ${icon("chevron-down")}</button><div id="stage${i}" ${i ? "hidden" : ""}><code>${rule}</code><p>${description}</p>${source(page, ref)}</div></div>`,
  )
  .join("");
const bodies = {
  gallery: view("media-gallery"),
  "": view("overview") + guide,
  prototypes: view("prototypes") + view("assembly") + view("gallery"),
  workspace: view("workspace")
    .replace("{{map}}", view("map"))
    .replace("{{operator}}", view("operator")),
  engineering: view("engineering").replace("{{guards}}", guardList),
  research:
    '<div class="switcher" aria-label="Results category">' +
    studies.map((s) => '<a href="#' + s.id + '">' + s.name + "</a>").join("") +
    "</div>" +
    research,
  team: view("team").replace(
    "{{members}}",
    team
      .map(
        ([name, usn]) =>
          "<li><span>" + name + "</span><code>" + usn + "</code></li>",
      )
      .join(""),
  ),
};
for (const [index, [key, label, heading, kicker]] of navigationPages.entries()) {
  const nav = view("navigation").replace(
    "{{links}}",
    navigationPages
      .map(
        ([slug, text]) =>
          '<li class="nav-item"><a class="nav-link' +
          (key === slug ? ' active" aria-current="page"' : '"') +
          ' href="/' +
          (slug ? slug + "/" : "") +
          '">' +
          text +
          "</a></li>",
      )
      .join(""),
  );
  const [next, nextLabel] = key === "gallery" ? pages[0] : pages[(index + 1) % pages.length];
  const onward =
    '<a class="onward" href="/' +
    (next ? next + "/" : "") +
    '"><span>Next</span>' +
    nextLabel +
    icon("arrow-right") +
    "</a>";
  const body = key
    ? '<div class="container inner">' +
      title(heading, kicker, key) +
      bodies[key] +
      '<div class="flow">' +
      onward +
      "</div></div>"
    : bodies[key];
  const path = "public/" + key;
  mkdirSync(path, { recursive: true });
  writeFileSync(
    path + "/index.html",
    `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${key ? label + " · LEENA" : "LEENA — Construction Robotics"}</title>
<meta name="description" content="LEENA construction robotics · ${heading} · Atria Institute of Technology, Bengaluru">
<link rel="icon" href="/logo.svg">${key ? "" : '<link rel="preload" href="/hero.webp" as="image">'}
<link rel="preload" href="/anton.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/agency.css"><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/pages.css">
<link rel="stylesheet" href="/operator.css">
${key === "gallery" ? '<link rel="stylesheet" href="/media-gallery.css"><script type="module" src="/media-gallery.js"></script>' : ""}
${!key ? '<script type="module" src="/overview.js"></script>' : key === "prototypes" ? '<script type="module" src="/gallery.js"></script>' : ""}
<script defer src="/bootstrap.js"></script><script defer src="/agency.js"></script><script type="module" src="/main.js"></script>
</head><body id="page-top" class="${key ? "sub " + key : "home"}">
<!-- Adapted from Start Bootstrap Agency v7.0.12, MIT (agency-license.txt) -->
${nav}<main>${body}</main>${view("footer")}${view("end")}</body></html>`,
  );
}
