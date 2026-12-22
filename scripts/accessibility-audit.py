from html.parser import HTMLParser
from pathlib import Path

class A11yAudit(HTMLParser):
    """Conservative static scan; reports candidates, not confirmed WCAG failures."""
    def __init__(self):
        super().__init__()
        self.controls = []
        self.links = []
        self.ids_with_text = set()
        self.label_for = set()
        self.label_stack = []
        self.text_stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        is_hidden = (
            "hidden" in a or a.get("aria-hidden", "").lower() == "true"
            or a.get("type", "").lower() == "hidden"
        )

        if tag == "label":
            target = a.get("for")
            if target:
                self.label_for.add(target)
            self.label_stack.append({"for": target, "text": ""})

        if a.get("id") and tag not in ("area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"):
            self.text_stack.append({"id": a["id"], "tag": tag, "text": ""})

        if tag in ("button", "input", "select", "textarea"):
            self.controls.append({
                "tag": tag, "id": a.get("id"), "aria": a.get("aria-label"),
                "labelledby": a.get("aria-labelledby"), "title": a.get("title"),
                "type": a.get("type", "").lower(), "placeholder": a.get("placeholder"),
                "wrapped_label": bool(self.label_stack), "hidden": is_hidden,
                "text": ""
            })
        elif tag == "a":
            self.links.append({
                "href": a.get("href", ""), "aria": a.get("aria-label"),
                "labelledby": a.get("aria-labelledby"), "title": a.get("title"),
                "hidden": is_hidden, "text": ""
            })

    def handle_data(self, data):
        for label in self.label_stack:
            label["text"] += data
        for item in self.text_stack:
            item["text"] += data
        # Text-only button/link names are handled conservatively by tracking
        # the nearest open element in the parser's current element stack.

    def handle_endtag(self, tag):
        if tag == "label" and self.label_stack:
            label = self.label_stack.pop()
            if label["for"] and label["text"].strip():
                self.label_for.add(label["for"])
        for i in range(len(self.text_stack) - 1, -1, -1):
            if self.text_stack[i]["tag"] == tag:
                del self.text_stack[i:]
                break

    def finish_names(self):
        self.ids_with_text = {
            item["id"] for item in self.text_stack if item["text"].strip()
        }

pages = [Path("index.html"), Path("admin.html")]
pages += sorted(Path("p").glob("*.html"))
unnamed_buttons = []
unlabeled_fields = []
placeholder_only = []
unnamed_links = []

for path in pages:
    if not path.exists():
        continue
    parser = A11yAudit()
    parser.feed(path.read_text(encoding="utf-8"))
    parser.finish_names()

    # Build accessible-name candidates from the markup. A wrapped label,
    # explicit label[for], aria-label, title, or resolvable aria-labelledby
    # counts as a name. Placeholder alone is reported separately.
    for item in parser.controls:
        if item["hidden"]:
            continue
        labelledby_ids = (item["labelledby"] or "").split()
        has_labelledby = bool(labelledby_ids) and all(
            target in parser.ids_with_text for target in labelledby_ids
        )
        has_name = bool(
            (item["aria"] or "").strip()
            or (item["title"] or "").strip()
            or item["wrapped_label"]
            or (item["id"] and item["id"] in parser.label_for)
            or has_labelledby
        )
        if item["tag"] == "button":
            # Button text is checked by a separate markup pass below; image-only
            # buttons without alt/ARIA/title remain review candidates.
            continue
        if item["type"] in ("hidden", "submit", "button", "reset", "image"):
            continue
        if not has_name:
            key = item["id"] or item["type"] or item["tag"]
            if item["placeholder"]:
                placeholder_only.append((str(path), key, item["placeholder"]))
            else:
                unlabeled_fields.append((str(path), key))

    # Check links and buttons with a lightweight tag scan that preserves
    # their complete inner text, including nested spans.
    class NameParser(HTMLParser):
        def __init__(self):
            super().__init__()
            self.stack = []
        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if tag in ("a", "button"):
                self.stack.append({
                    "tag": tag, "href": a.get("href", ""),
                    "aria": a.get("aria-label"), "labelledby": a.get("aria-labelledby"),
                    "title": a.get("title"), "hidden": (
                        "hidden" in a or a.get("aria-hidden", "").lower() == "true"
                    ), "text": ""
                })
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
                    unnamed_buttons.append((str(path), "(no accessible name)"))
                if tag == "a":
                    href = item["href"].strip()
                    if href and not href.startswith("#") and href != "javascript:void(0)" and not named:
                        unnamed_links.append((str(path), href))

    names = NameParser()
    names.feed(path.read_text(encoding="utf-8"))

print(f"Accessibility review pages: {len(pages)}")
print(f"Buttons without an accessible name (review only): {len(unnamed_buttons)}")
for page, item in unnamed_buttons[:20]:
    print(f"  button {page}: {item}")
print(f"Form fields without a label/ARIA name (review only): {len(unlabeled_fields)}")
for page, item in unlabeled_fields[:30]:
    print(f"  field {page}: {item}")
print(f"Placeholder-only fields (review separately): {len(placeholder_only)}")
for page, item, placeholder in placeholder_only[:30]:
    print(f"  field {page}: {item} [placeholder: {placeholder}]")
print(f"Links without an accessible name (review only): {len(unnamed_links)}")
for page, href in unnamed_links[:20]:
    print(f"  link {page}: {href}")
