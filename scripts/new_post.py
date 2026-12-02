#!/usr/bin/env python3
"""Create a draft post with its body, images, code, and files in one folder."""

from __future__ import annotations

import argparse
from datetime import date, datetime
import json
from pathlib import Path
import re
import shutil
import sys
from zoneinfo import ZoneInfo


def create_post(args: argparse.Namespace) -> Path:
    root = args.source_root.resolve()
    if not (root / "_config.yml").is_file():
        raise ValueError(f"블로그 저장소가 아닙니다: {root}")
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        raise ValueError("폴더 이름은 영문 소문자, 숫자, 하이픈으로 적어 주세요. 예: openvla-action-token")
    if not args.title.strip():
        raise ValueError("글 제목을 입력해 주세요.")
    date.fromisoformat(args.date)
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.date):
        raise ValueError("날짜는 YYYY-MM-DD 형식으로 적어 주세요.")
    topic_ids = re.findall(r"^\s*-\s*id:\s*([a-z0-9-]+)\s*$", (root / "_data/topics.yml").read_text(), re.M)
    if args.topic is not None and args.topic not in topic_ids:
        raise ValueError(f"등록된 주제를 골라 주세요: {', '.join(topic_ids)}")

    template = root / "_templates/post"
    body = (template / "post.md.template").read_text(encoding="utf-8")
    quoted = lambda value: json.dumps(value, ensure_ascii=False)
    values = {
        "TITLE": quoted(args.title.strip()),
        "SERIES": quoted(args.series), "ORDER": "null" if args.order is None else str(args.order),
        "TAGS": quoted(list(dict.fromkeys(
            tag.strip() for tag in ([args.topic] if args.topic else []) + args.tag if tag.strip()
        ))),
        "DATE": quoted(f"{args.date} 00:00:00 +0900"),
    }
    for key, value in values.items():
        body = body.replace("@@" + key + "@@", value)

    posts = root / "_posts"
    stem = f"{args.date}-{args.slug}"
    target = posts / stem
    if target.exists() or target.is_symlink():
        raise ValueError(f"이미 있는 글 폴더입니다. 덮어쓰지 않았습니다: {target}")
    # The site's permalink uses year + slug, so a repeated slug in the same year collides.
    if posts.exists():
        for old in posts.rglob(f"{args.date[:4]}-??-??-{args.slug}.*"):
            if old.is_file() and old.suffix.lower() in {".md", ".markdown", ".html"}:
                raise ValueError(f"같은 연도에 같은 주소를 쓰는 글이 있습니다: {old}")

    shutil.copytree(template, target)
    (target / "post.md.template").unlink()
    post = target / f"{stem}.md"
    post.write_text(body, encoding="utf-8")
    return post


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug", nargs="?", help="짧은 영문 폴더 이름. 예: openvla-action-token")
    parser.add_argument("--title", help="화면에 표시할 글 제목")
    parser.add_argument("--topic", help="기존 명령 호환: 대표 주제 ID를 태그에 추가 (생략 가능)")
    parser.add_argument("--series", default="", help="시리즈 이름 (생략하면 개별 기록)")
    parser.add_argument("--order", type=int, help="시리즈 안에서 읽는 순서")
    parser.add_argument("--tag", action="append", default=[], help="태그. 여러 번 지정 가능")
    parser.add_argument("--date", default=datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat())
    parser.add_argument("--source-root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    if not args.slug or not args.title:
        if not sys.stdin.isatty():
            parser.error("폴더 이름과 --title을 지정하거나, 터미널에서 인자 없이 실행해 주세요.")
        args.slug = args.slug or input("폴더 이름 (예: openvla-action-token): ").strip()
        args.title = args.title or input("글 제목: ").strip()
    try:
        post = create_post(args)
    except (ValueError, OSError) as error:
        print(f"만들지 못했습니다: {error}", file=sys.stderr)
        return 1
    print(f"새 글 초안을 만들었습니다:\n{post}\n")
    print("같은 폴더의 images/에는 그림, code/에는 코드, files/에는 첨부파일을 넣으세요.")
    print("본문과 설정을 수정한 뒤 published: true로 바꾸고 GitHub main에 저장하면 공개됩니다.")
    print("이 명령은 글을 만들기만 하며 GitHub에 업로드하지 않습니다.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
