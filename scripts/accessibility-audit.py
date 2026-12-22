from html.parser import HTMLParser
from pathlib import Path

class A11yAudit(HTMLParser):
    def __init__(self):
        super().__init__()
        self.controls = []
        self.links = []
        self.labels = []
        self.current = None
        self.label_for = set()
        self.open_labels = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "label":
            target = a.get("for")
            if target:
                self.label_for.add(target)
            self.open_labels.append({"for": target, "text": ""})
        if tag in ("button", "input", "select", "textarea"):
            item = {"tag": tag, "id": a.get("id"), "aria": a.get("aria-label"),
                    "title": a.get("title"), "type": a.get("type"), "text": ""}
            self.controls.append(item)
            if tag == "button":
                self.current = ("control", item)
        elif tag == "a":
            item = {"href": a.get("href", ""), "aria": a.get("aria-label"),
                    "title": a.get("title"), "text": ""}
            self.links.append(item)
            self.current = ("link", item)
        elif tag == "img" and self.current:
            kind, item = self.current
            if a.get("alt"):
                item["text"] += " " + a["alt"]

    def handle_data(self, data):
        if self.current:
            self.current[1]["text"] += data
        for label in self.open_labels:
            label["text"] += data

    def handle_endtag(self, tag):
        if tag == "label" and self.open_labels:
            label = self.open_labels.pop()
            if label["for"] and label["text"].strip():
                self.label_for.add(label["for"])
        if tag in ("button", "a"):
            self.current = None

pages = [Path("index.html"), Path("admin.html")]
pages += sorted(Path("p").glob("*.html"))
unnamed_buttons = []
unlabeled_fields = []
unnamed_links = []
for path in pages:
    if not path.exists():
        continue
    parser = A11yAudit()
    parser.feed(path.read_text(encoding="utf-8"))
    for item in parser.controls:
        if item["tag"] == "button":
            if not (item["aria"] or item["title"] or item["text"].strip()):
                unnamed_buttons.append((str(path), item["id"] or "(no id)"))
        elif item["type"] not in ("hidden", "submit", "button", "reset", "image"):
            if not (item["aria"] or item["title"] or (item["id"] and item["id"] in parser.label_for)):
                unlabeled_fields.append((str(path), item["id"] or item["type"] or item["tag"]))
    for item in parser.links:
        if item["href"].startswith("#") or item["href"].strip() in ("", "javascript:void(0)"):
            continue
        if not (item["aria"] or item["title"] or item["text"].strip()):
            unnamed_links.append((str(path), item["href"]))

print(f"Accessibility review pages: {len(pages)}")
print(f"Buttons without an accessible name (review only): {len(unnamed_buttons)}")
for page, item in unnamed_buttons[:20]:
    print(f"  button {page}: {item}")
print(f"Form fields without an explicit label/ARIA name (review only): {len(unlabeled_fields)}")
for page, item in unlabeled_fields[:30]:
    print(f"  field {page}: {item}")
print(f"Links without an accessible name (review only): {len(unnamed_links)}")
for page, href in unnamed_links[:20]:
    print(f"  link {page}: {href}")
