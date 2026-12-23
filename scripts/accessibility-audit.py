from html.parser import HTMLParser
from pathlib import Path

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input",
        "link", "meta", "param", "source", "track", "wbr"}
IGNORED_INPUT_TYPES = {"hidden", "submit", "button", "reset", "image"}

class A11yAudit(HTMLParser):
    """Conservative static scan; findings are candidates, not confirmed WCAG failures."""
    def __init__(self):
        super().__init__()
        self.controls = []
        self.label_for = set()
        self.label_stack = []
        self.element_stack = []
        self.ids_with_text = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        parent_hidden = any(node["hidden"] for node in self.element_stack)
        hidden = parent_hidden or (
            "hidden" in a or a.get("aria-hidden", "").lower() == "true"
            or (tag == "input" and a.get("type", "").lower() == "hidden")
        )
        node = {"tag": tag, "id": a.get("id"), "hidden": hidden, "text": ""}
        if tag not in VOID:
            self.element_stack.append(node)

        if tag == "label":
            self.label_stack.append({"for": a.get("for"), "text": ""})

        if tag in ("button", "input", "select", "textarea"):
            self.controls.append({
                "tag": tag, "id": a.get("id"), "aria": a.get("aria-label"),
                "labelledby": a.get("aria-labelledby"), "title": a.get("title"),
                "type": a.get("type", "").lower(), "placeholder": a.get("placeholder"),
                "wrapped_label": bool(self.label_stack), "hidden": hidden,
            })

    def handle_data(self, data):
        for node in self.element_stack:
            if node["id"]:
                node["text"] += data
        for label in self.label_stack:
            label["text"] += data

    def handle_endtag(self, tag):
        if tag == "label" and self.label_stack:
            label = self.label_stack.pop()
            if label["for"] and label["text"].strip():
                self.label_for.add(label["for"])
        for i in range(len(self.element_stack) - 1, -1, -1):
            if self.element_stack[i]["tag"] == tag:
                for node in self.element_stack[i:]:
                    if node["id"] and node["text"].strip():
                        self.ids_with_text.add(node["id"])
                del self.element_stack[i:]
                break

    def finish(self):
        for node in self.element_stack:
            if node["id"] and node["text"].strip():
                self.ids_with_text.add(node["id"])

class NameParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.unnamed_buttons = []
        self.unnamed_links = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        parent_hidden = any(item["hidden"] for item in self.stack)
        if tag in ("a", "button"):
            self.stack.append({
                "tag": tag, "href": a.get("href", ""),
                "aria": a.get("aria-label"), "labelledby": a.get("aria-labelledby"),
                "title": a.get("title"), "hidden": parent_hidden or (
                    "hidden" in a or a.get("aria-hidden", "").lower() == "true"
                ), "text": ""
            })
        elif self.stack and tag == "img" and a.get("alt"):
            for item in self.stack:
                item["text"] += a["alt"]

    def handle_data(self, data):
        for item in self.stack:
            item["text"] += data

    def handle_endtag(self, tag):
        if self.stack and self.stack[-1]["tag"] == tag:
            item = self.stack.pop()
            if item["hidden"]:
                return
            named = bool(
                (item["aria"] or "").strip() or (item["title"] or "").strip()
                or item["text"].strip() or (item["labelledby"] or "").strip()
            )
            if tag == "button" and not named:
                self.unnamed_buttons.append("(no accessible name)")
            elif tag == "a":
                href = item["href"].strip()
                if href and not href.startswith("#") and href != "javascript:void(0)" and not named:
                    self.unnamed_links.append(href)

SKIP_DIRS = {".git", "node_modules", "_site"}
pages = sorted(
    path for path in Path(".").rglob("*.html")
    if path.is_file() and not (set(path.parts) & SKIP_DIRS)
)
unnamed_buttons = []
unlabeled_fields = []
placeholder_only = []
unnamed_links = []

for path in pages:
    if not path.exists():
        continue
    source = path.read_text(encoding="utf-8")
    parser = A11yAudit()
    parser.feed(source)
    parser.finish()

    for item in parser.controls:
        if item["hidden"] or item["type"] in IGNORED_INPUT_TYPES:
            continue
        labelledby = (item["labelledby"] or "").split()
        has_labelledby = bool(labelledby) and all(
            target in parser.ids_with_text for target in labelledby
        )
        has_name = bool(
            (item["aria"] or "").strip() or (item["title"] or "").strip()
            or item["wrapped_label"]
            or (item["id"] and item["id"] in parser.label_for)
            or has_labelledby
        )
        if item["tag"] == "button":
            continue  # Button/link text is checked in the nested-content pass.
        if not has_name:
            key = item["id"] or item["type"] or item["tag"]
            if item["placeholder"]:
                placeholder_only.append((str(path), key, item["placeholder"]))
            else:
                unlabeled_fields.append((str(path), key))

    names = NameParser()
    names.feed(source)
    for item in names.unnamed_buttons:
        unnamed_buttons.append((str(path), item))
    for href in names.unnamed_links:
        unnamed_links.append((str(path), href))

print(f"Accessibility review pages: {len(pages)}")
print(f"Buttons without an accessible name (review only): {len(unnamed_buttons)}")
for page, item in unnamed_buttons[:20]:
    print(f"  button {page}: {item}")
print(f"Form fields without a label/ARIA name (review only): {len(unlabeled_fields)}")
for page, item in unlabeled_fields[:30]:
    print(f"  field {page}: {item}")
placeholder_groups = {}
for page, item, placeholder in placeholder_only:
    key = (item, placeholder)
    placeholder_groups.setdefault(key, []).append(page)
print(f"Placeholder-only fields (review separately; not confirmed failures): {len(placeholder_only)}")
print(f"Unique placeholder-only field patterns: {len(placeholder_groups)}")
for (item, placeholder), locations in sorted(
    placeholder_groups.items(), key=lambda entry: len(entry[1]), reverse=True
)[:30]:
    examples = ", ".join(locations[:3])
    suffix = f" (+{len(locations) - 3} more)" if len(locations) > 3 else ""
    print(f"  field {item}: {len(locations)} occurrence(s) [placeholder: {placeholder}]")
    print(f"    examples: {examples}{suffix}")
print(f"Links without an accessible name (review only): {len(unnamed_links)}")
for page, href in unnamed_links[:20]:
    print(f"  link {page}: {href}")
