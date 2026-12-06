#!/usr/bin/env python3
"""Check rendered reading navigation without adding posts to the real site.

Default: copy the site into a TemporaryDirectory, add five published fixture
posts and a draft bundle, run the caller's ``bundle exec jekyll build``, and
inspect the generated HTML and copied post assets.

After a separate production build, run:
    python3 scripts/check_reading_navigation.py --production-dir _site

Only the standard library is used. Bundler's environment is inherited; when
BUNDLE_PATH is set by the caller, an absolute path is recommended.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


MARKER = "READING_NAVIGATION_FIXTURE_"
FIXTURE_ROUTE = "__reading-navigation-fixture__"
FIXTURE_SLUG = "reading-navigation-fixture"
SERIES = "OpenVLA 읽기"
COPY_EXCLUDES = {
    ".git", ".bundle", ".jekyll-cache", ".jekyll-metadata", ".sass-cache",
    "__pycache__", "node_modules", "vendor", "preview", "lighthouse_results",
}
VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
    "meta", "param", "source", "track", "wbr",
}
TEXT_SUFFIXES = {
    ".html", ".htm", ".json", ".xml", ".js", ".txt", ".rss", ".atom",
    ".webmanifest", ".md", ".py", ".svg",
}


@dataclass
class BundleFixtures:
    published_name: str
    draft_name: str
    assets: dict[str, bytes]


@dataclass
class Node:
    tag: str
    attrs: dict[str, str] = field(default_factory=dict)
    children: list[Node | str] = field(default_factory=list)

    def descendants(self):
        for child in self.children:
            if isinstance(child, Node):
                yield child
                yield from child.descendants()

    def text(self) -> str:
        return "".join(c.text() if isinstance(c, Node) else c for c in self.children)


class Document(HTMLParser):
    def __init__(self, html: str):
        super().__init__(convert_charrefs=True)
        self.root = Node("document")
        self.stack = [self.root]
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        node = Node(tag, {key: value or "" for key, value in attrs})
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID_TAGS:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def read_document(path: Path) -> Node:
    require(path.is_file(), f"Generated HTML is missing: {path}")
    return Document(path.read_text(encoding="utf-8")).root


def one_section(root: Node, attribute: str, value: str) -> Node:
    found = [node for node in root.descendants()
             if node.tag == "section" and node.attrs.get(attribute) == value]
    require(len(found) == 1,
            f"Expected one section[{attribute}={value!r}], found {len(found)}")
    return found[0]


def fixture_id(href: str) -> str | None:
    path = unquote(urlsplit(href).path)
    match = re.search(r"/" + re.escape(FIXTURE_ROUTE) + r"/([a-e])(?:/|$)", path)
    return match.group(1).upper() if match else None


def fixture_links(root: Node) -> set[str]:
    return {value for node in root.descendants() if node.tag == "a"
            if (value := fixture_id(node.attrs.get("href", ""))) is not None}


def reading_order(root: Node) -> list[str]:
    """Read ol.reading-posts > li > a[data-post-link] in DOM order."""
    result = []
    for listing in root.descendants():
        if listing.tag != "ol" or "reading-posts" not in listing.attrs.get("class", "").split():
            continue
        for item in listing.children:
            if not isinstance(item, Node) or item.tag != "li":
                continue
            for link in item.children:
                if isinstance(link, Node) and link.tag == "a" and "data-post-link" in link.attrs:
                    value = fixture_id(link.attrs.get("href", ""))
                    if value is not None:
                        result.append(value)
    return result


def target_file(output: Path, href: str, baseurl: str) -> Path:
    """Map a rendered absolute/site-relative archive URL to its output file."""
    path = unquote(urlsplit(href).path)
    require(path.startswith("/"), f"Expected an absolute archive path: {href!r}")
    if baseurl:
        require(path == baseurl or path.startswith(baseurl + "/"),
                f"Archive link lost the configured baseurl {baseurl!r}: {href!r}")
        path = path[len(baseurl):]
    target = output / path.lstrip("/")
    require(target.resolve().is_relative_to(output.resolve()), f"Unsafe archive path: {href!r}")
    return target if target.suffix else target / "index.html"


def find_tag_link(tags: Node, tag: str) -> Node:
    matches = []
    for node in tags.descendants():
        if node.tag != "a" or "data-tag-link" not in node.attrs:
            continue
        label = " ".join(node.text().split()).lstrip("#").strip()
        # Also accept a badge such as 'policy (3)' or 'policy3'.
        if (node.attrs.get("data-tag-link") == tag
                or re.fullmatch(re.escape(tag) + r"(?:\s*[\[(]?\d+[\])]?)?", label)):
            matches.append(node)
    require(len(matches) == 1, f"Expected one tag link for {tag!r}, found {len(matches)}")
    return matches[0]


def create_bundle(source: Path, slug: str, date: str, title: str,
                  tags: list[str], topic: str | None = None) -> tuple[Path, list[str]]:
    command = [sys.executable, str(source / "scripts" / "new_post.py"), slug,
               "--title", title, "--date", date,
               "--series", SERIES, "--order", "10", "--source-root", str(source)]
    if topic is not None:
        command.extend(["--topic", topic])
    for tag in tags:
        command.extend(["--tag", tag])
    subprocess.run(command, cwd=source, check=True, capture_output=True, text=True)
    bundle = source / "_posts" / f"{date}-{slug}"
    post = bundle / f"{bundle.name}.md"
    require(post.is_file(), f"new_post.py did not create the bundle Markdown: {post}")
    content = post.read_text(encoding="utf-8")
    require(content.startswith("---\n"), "Scaffold post must start with YAML front matter")
    require(re.search(r"(?m)^published:\s*false\s*$", content) is not None,
            "New posts must default to published: false")
    tag_line = re.search(r"(?m)^tags:\s*(\[.*\])\s*$", content)
    require(tag_line is not None, "Scaffold must write its tags as a YAML-compatible JSON list")
    saved_tags = json.loads(tag_line.group(1))
    expected_tags = set(tags) | ({topic} if topic else set())
    require(set(saved_tags) == expected_tags and len(saved_tags) == len(expected_tags),
            f"Scaffold must preserve and deduplicate requested tags: {saved_tags!r}")
    require(re.search(r"(?m)^topic:", content) is None,
            "New posts must use tags without requiring a single topic")
    for bucket in ("images", "code", "files"):
        require((bundle / bucket / ".gitkeep").is_file(),
                f"Scaffold did not preserve the empty {bucket}/ directory")
    return bundle, command


def bundle_contents(bundle: Path) -> dict[str, bytes]:
    return {path.relative_to(bundle).as_posix(): path.read_bytes()
            for path in bundle.rglob("*") if path.is_file()}


def add_fixtures(source: Path) -> BundleFixtures:
    # A is newest and B oldest: neither descending date nor string sorting can
    # accidentally satisfy the required B(2), A(10), C(no order) sequence.
    fixtures = [
        ("B", "2001-01-01", "vla", SERIES, 2, ["vla", "architecture", "benchmark", "policy"]),
        ("C", "2001-01-03", "vla", SERIES, None, ["architecture", "benchmark", "행동 토큰"]),
        ("D", "2001-01-02", "tactile", "새 촉각 시리즈", 1, ["촉각"]),
        ("E", "2001-01-04", None, None, None, ["policy", "촉각"]),
    ]
    posts = source / "_posts"
    posts.mkdir(exist_ok=True)

    bundle, command = create_bundle(source, f"{FIXTURE_SLUG}-a", "2001-01-05",
                                    f"{MARKER}A", ["vla", "architecture", "benchmark", "policy", "행동 토큰", "benchmark"])
    post = bundle / f"{bundle.name}.md"
    content = post.read_text(encoding="utf-8")
    content, replacements = re.subn(r"(?m)^published:\s*false\s*$", "published: true", content, count=1)
    require(replacements == 1, "Could not publish the temporary fixture A")
    content = content.replace("---\n", f"---\npermalink: /{FIXTURE_ROUTE}/a/\n", 1)
    content += (
        f"\n\n{MARKER}A: temporary navigation and bundle check only.\n\n"
        '{% include post_image.liquid file="diagram.svg" '
        f'alt="{MARKER}IMAGE_ALT" caption="{MARKER}IMAGE_CAPTION" %}}\n\n'
        '[Fixture code]({{ page.asset_dir | append: \'/code/example.py\' | relative_url }})\n\n'
        '[Fixture notes]({{ page.asset_dir | append: \'/files/2001-01-06-attachment.md\' | relative_url }})\n'
    )
    post.write_text(content, encoding="utf-8")
    assets = {
        "images/diagram.svg": (
            '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="24">'
            f'<text x="0" y="18">{MARKER}SVG</text></svg>\n'
        ).encode(),
        "code/example.py": (
            f'# {MARKER}RAW_CODE\n'
            'template = "{{ page.title }}"\n'
            'liquid_tag = "{% assign example = 42 %}"\n'
        ).encode(),
        "files/2001-01-06-attachment.md": (
            f'---\ntitle: "{MARKER}ATTACHMENT_NOT_A_POST"\n'
            'layout: post\npublished: true\n---\n\n'
            '{{ page.title }} must stay literal in this downloadable Markdown.\n'
        ).encode(),
    }
    for relative, contents in assets.items():
        (bundle / relative).write_bytes(contents)

    before = bundle_contents(bundle)
    duplicate = subprocess.run(command, cwd=source, capture_output=True, text=True)
    require(duplicate.returncode != 0, "new_post.py accepted a duplicate bundle")
    require(bundle_contents(bundle) == before,
            "A duplicate new_post.py invocation changed an existing post or asset")

    draft, _ = create_bundle(source, f"{FIXTURE_SLUG}-draft", "2001-01-07",
                             f"{MARKER}DRAFT", ["policy"], topic="vla")
    for relative, contents in assets.items():
        (draft / relative).write_bytes(contents.replace(MARKER.encode(), f"{MARKER}DRAFT_".encode()))
    print("PASS: tag-only scaffold, repeated tags, legacy --topic alias, draft default, and duplicate protection")

    for key, date, topic, series, order, tags in fixtures:
        lines = ["---", "layout: post", f'title: "{MARKER}{key}"',
                 f"date: {date} 12:00:00 +0000",
                 f"permalink: /{FIXTURE_ROUTE}/{key.lower()}/",
                 "related_posts: false", "tags:"]
        lines.extend(f'  - "{tag}"' for tag in tags)
        if topic is not None:
            lines.append(f"topic: {topic}")
        if series is not None:
            lines.append(f'series: "{series}"')
        if order is not None:
            lines.append(f"series_order: {order}")
        lines.extend(["---", "", f"{MARKER}{key}: temporary navigation check only.", ""])
        (posts / f"{date}-{FIXTURE_ROUTE}-{key.lower()}.md").write_text(
            "\n".join(lines), encoding="utf-8")
    return BundleFixtures(bundle.name, draft.name, assets)


def check_rendered_navigation(output: Path, baseurl: str) -> None:
    expected = {"policy": {"A", "B", "E"}, "행동 토큰": {"A", "C"}, "촉각": {"D", "E"},
                "architecture": {"A", "B", "C"}, "benchmark": {"A", "B", "C"}}
    for page in (output / "index.html", output / "blog" / "index.html"):
        root = read_document(page)
        catalogs = [node for node in root.descendants() if "data-reading-catalog" in node.attrs]
        require(len(catalogs) == 1, f"{page}: expected one catalog")
        catalog = catalogs[0]
        items = [node for node in catalog.descendants() if "data-catalog-post" in node.attrs]
        fixture_items = {}
        order = []
        for item in items:
            links = [node for node in item.descendants()
                     if node.tag == "a" and "data-post-link" in node.attrs]
            require(len(links) == 1, "Every catalog item needs exactly one primary post link")
            require("hidden" not in item.attrs, "Posts must remain visible without JavaScript")
            key = fixture_id(links[0].attrs.get("href", ""))
            if key:
                require(key not in fixture_items, f"Catalog duplicated post {key}")
                require(links[0].attrs["href"] == f"{baseurl}/{FIXTURE_ROUTE}/{key.lower()}/",
                        "Catalog post link lost baseurl")
                fixture_items[key] = item
                order.append(key)
        require(order == ["A", "E", "C", "D", "B"],
                f"Home/blog must list all posts once in descending date order; got {order}")
        filters = [node for node in catalog.descendants() if "data-filter-tag" in node.attrs]
        filter_tags = [node.attrs["data-filter-tag"] for node in filters]
        require(filter_tags.count("") == 1 and len(filter_tags) == len(set(filter_tags)),
                "Filter choices must include one All choice and no duplicates")
        used_tags = {tag for item in items for tag in json.loads(item.attrs["data-post-tags"])}
        require(set(filter_tags) == used_tags | {""}, "Filters must match actual published tags only")
        for tag, keys in expected.items():
            matches = {key for key, item in fixture_items.items()
                       if tag in json.loads(item.attrs["data-post-tags"])}
            require(matches == keys, f"Catalog tag {tag!r}: expected {keys}, found {matches}")
        fallback = [node for node in catalog.descendants() if "data-catalog-fallback" in node.attrs]
        require(len(fallback) == 1 and "hidden" not in fallback[0].attrs,
                "Native tag links must be usable if JavaScript does not run")
        for link in fallback[0].descendants():
            if link.tag == "a":
                require(target_file(output, link.attrs["href"], baseurl).is_file(),
                        "Catalog fallback link has no generated destination")
    print("PASS: home/blog list every published post once, newest first, with exact tag filters")
    print("PASS: Korean/space-containing tags, baseurl, and no-JavaScript archive fallback")

    tags = read_document(output / "tags" / "index.html")
    for tag, ids in expected.items():
        href = find_tag_link(tags, tag).attrs.get("href", "")
        archive = read_document(target_file(output, href, baseurl))
        found = fixture_links(archive)
        require(found == ids, f"Tag {tag!r}: expected fixture links {sorted(ids)}, got {sorted(found)}")
        if tag in {"architecture", "benchmark"}:
            ordered_series = one_section(archive, "data-series", SERIES)
            require(reading_order(ordered_series) == ["B", "A", "C"],
                    f"{tag!r} archive: series must be B(2), A(10), C(missing) exactly once")
            links = [node for node in archive.descendants()
                     if node.tag == "a" and "data-post-link" in node.attrs
                     and fixture_id(node.attrs.get("href", "")) == "A"]
            require(len(links) == 1 and links[0].attrs.get("href") == f"{baseurl}/{FIXTURE_ROUTE}/a/",
                    f"{tag!r} archive: one shared post URL must appear exactly once")
        if tag == "촉각":
            free_series = one_section(archive, "data-series", "새 촉각 시리즈")
            require(reading_order(free_series) == ["D"], "New, undeclared series must render")
    print("PASS: native tag archives retain numeric/manual series order and shared canonical post URLs")


def check_rendered_bundles(output: Path, baseurl: str, fixtures: BundleFixtures) -> None:
    published = read_document(output / FIXTURE_ROUTE / "a" / "index.html")
    asset_url = f"{baseurl}/assets/posts/{fixtures.published_name}"
    image = [node for node in published.descendants()
             if node.tag == "img" and node.attrs.get("alt") == f"{MARKER}IMAGE_ALT"]
    require(len(image) == 1, "The image helper must render exactly one fixture image with its alt text")
    require(image[0].attrs.get("src") == asset_url + "/images/diagram.svg",
            f"Image helper URL is incorrect or lost baseurl: {image[0].attrs.get('src')!r}")
    require(f"{MARKER}IMAGE_CAPTION" in published.text(), "The image helper lost the caption")
    for label, relative in (("Fixture code", "code/example.py"),
                            ("Fixture notes", "files/2001-01-06-attachment.md")):
        links = [node for node in published.descendants()
                 if node.tag == "a" and node.text().strip() == label]
        require(len(links) == 1, f"Expected one rendered {label!r} attachment link")
        require(links[0].attrs.get("href") == f"{asset_url}/{relative}",
                f"{label} URL is incorrect or lost baseurl: {links[0].attrs.get('href')!r}")
    for relative, contents in fixtures.assets.items():
        destination = target_file(output, f"{asset_url}/{relative}", baseurl)
        require(destination.is_file(), f"Published bundle asset is missing: {destination}")
        require(destination.read_bytes() == contents,
                f"Bundle asset was processed or changed instead of copied byte-for-byte: {relative}")
    for bucket in ("images", "code", "files"):
        require(not (output / "assets" / "posts" / fixtures.published_name / bucket / ".gitkeep").exists(),
                f"Scaffold placeholder leaked into published {bucket}/ assets")

    failures = []
    for path in output.rglob("*"):
        relative = path.relative_to(output).as_posix()
        if fixtures.draft_name in relative:
            failures.append(relative)
        elif path.is_file() and path.suffix.lower() in TEXT_SUFFIXES:
            contents = path.read_bytes()
            if f"{MARKER}DRAFT".encode() in contents:
                failures.append(relative)
            if (f"{MARKER}ATTACHMENT_NOT_A_POST".encode() in contents
                    and relative != f"assets/posts/{fixtures.published_name}/files/2001-01-06-attachment.md"):
                failures.append(relative)
    require(not failures, "Draft or attachment became a published page/navigation entry: " + ", ".join(failures[:15]))
    require(not (output / "_templates").exists(), "Authoring templates leaked into the built site")
    require(not (output / "_includes" / "post_image.liquid").exists(),
            "The image helper source leaked into the built site")
    require(not any(output.rglob("post.md.template")), "The post scaffold template was published")
    print("PASS: image/caption and attachment links retain baseurl; all asset bytes are unchanged")
    print("PASS: draft pages/assets, dated attachment posts, and scaffold/helper sources remain unpublished")


def ignore_copy(_directory, names):
    return [name for name in names if name in COPY_EXCLUDES or name.startswith("_site")]


def check_fixtures(source: Path) -> None:
    require((source / "_config.yml").is_file(), f"Not a site source directory: {source}")
    with tempfile.TemporaryDirectory(prefix="research-notes-navigation-") as temp:
        temporary = Path(temp)
        fixture_source = temporary / "source"
        output = temporary / "output"
        shutil.copytree(source, fixture_source, ignore=ignore_copy, symlinks=True)
        fixtures = add_fixtures(fixture_source)
        # A nonempty baseurl exposes helper/link bugs that a root-domain site
        # would conceal. Keep the override outside the copied site source.
        baseurl = f"/{FIXTURE_ROUTE}"
        override = temporary / "fixture-config.yml"
        override.write_text(f'baseurl: "{baseurl}"\n', encoding="utf-8")
        command = ["bundle", "exec", "jekyll", "build", "--source", str(fixture_source),
                   "--destination", str(output), "--config",
                   f"{fixture_source / '_config.yml'},{override}", "--trace"]
        print("Building isolated navigation fixtures with the caller's Bundler environment...", flush=True)
        subprocess.run(command, cwd=source, check=True)
        check_rendered_navigation(output, baseurl)
        check_rendered_bundles(output, baseurl, fixtures)
    print("PASS: fixture source and output removed; the original site was not changed")


def check_production(output: Path) -> None:
    require((output / "index.html").is_file(), f"Production build/index.html is missing: {output}")
    markers = [MARKER.encode(), FIXTURE_ROUTE.encode(), FIXTURE_SLUG.encode()]
    failures = []
    checked = 0
    # HTML, search data, feeds, sitemap, and other published text assets.
    for path in output.rglob("*"):
        relative = path.relative_to(output).as_posix()
        if any(marker.decode() in relative for marker in markers):
            failures.append(relative)
        elif path.is_file() and path.suffix.lower() in TEXT_SUFFIXES:
            checked += 1
            content = path.read_bytes()
            if any(marker in content for marker in markers):
                failures.append(relative)
    require(not failures, "Navigation fixtures leaked into production: " + ", ".join(failures[:15]))
    print(f"PASS: no fixture paths or markers in {checked} production text assets")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source-root", type=Path, default=Path(__file__).resolve().parents[1],
                        help="Site source; defaults to the parent of scripts/.")
    parser.add_argument("--production-dir", type=Path,
                        help="Only inspect this existing production output for fixture leakage; do not build.")
    args = parser.parse_args()
    try:
        if args.production_dir is not None:
            check_production(args.production_dir.resolve())
        else:
            check_fixtures(args.source_root.resolve())
    except (AssertionError, OSError, subprocess.CalledProcessError) as error:
        print(f"FAIL: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
