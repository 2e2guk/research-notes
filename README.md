# Research Notes

이강욱의 논문 읽기 기록과 CV를 위한 GitHub Pages 사이트입니다.

- 테마: [al-folio v1.2](https://github.com/alshedivat/al-folio/releases/tag/v1.2)
- 원본 commit: `b95d6d61a1b0663529094b1b5f4fbe8aa41f8a04`
- 블로그 주소: https://2e2guk.github.io/research-notes/
- 기존 https://2e2guk.github.io/ 블로그와는 별도로 운영합니다.

## 수정할 파일

| 작업 | 파일 |
| --- | --- |
| 소개 | `_pages/about.md` |
| CV | `_pages/cv.md`와 `assets/pdf/Ganguk_Lee_CV.pdf` |
| 새 논문 글 | `python3 scripts/new_post.py`로 생성 |
| 글 본문 | `_posts/YYYY-MM-DD-slug/YYYY-MM-DD-slug.md` |
| 글의 그림·코드·첨부파일 | 같은 글 폴더의 `images/`, `code/`, `files/` |
| 새 글 기본 양식 | `_templates/post/post.md.template` |
| 기존 방식의 글 초안 | `_drafts/paper-review.md` (계속 사용 가능) |
| 공용 그림·PDF | `assets/img/`, `assets/pdf/` |
| 사이트 설정 | `_config.yml` |
| 주제 이름·설명·순서 | `_data/topics.yml` |

기본 검색은 제목과 글의 짧은 설명을 대상으로 합니다. 라이트/다크 전환, 수식과 클릭 이미지 확대 기능을 활성화했습니다.
기존 `_posts/YYYY-MM-DD-title.md` 글도 그대로 지원합니다. 새 글에는 아래의 폴더별 작성 방식을 권장합니다.

## 한 폴더에서 글 작성하기

저장소 폴더에서 다음 명령을 실행하면 폴더 이름과 글 제목을 물어봅니다. Python 3.9 이상을 사용합니다.

```sh
python3 scripts/new_post.py
```

처음부터 정보를 지정할 수도 있습니다.

```sh
python3 scripts/new_post.py openvla-action-token \
  --title "OpenVLA의 Action Token 이해하기" \
  --topic vla --series "OpenVLA 읽기" --order 20 \
  --tag OpenVLA --tag "행동 표현"
```

날짜는 한국 시간의 오늘 날짜입니다. `--date 2026-12-02`처럼 직접 지정할 수도 있습니다. 위 예시를 2026년 12월 2일에 실행하면 다음 구조가 생깁니다.

```text
_posts/2026-12-02-openvla-action-token/
├── 2026-12-02-openvla-action-token.md   # 본문과 제목·태그·시리즈 설정
├── images/                            # 논문 그림, 캡처
├── code/                              # 예제 코드
└── files/                             # PDF 등 첨부파일
```

스크립트는 `_templates/post/`를 복사해 파일과 폴더를 만듭니다. 기존 글을 덮어쓰거나 GitHub에 업로드하지 않습니다. 기본 본문을 바꾸고 싶으면 `_templates/post/post.md.template`를 수정하세요. 새로 생성하는 글부터 적용되고 기존 글은 바뀌지 않습니다.

1. 생성된 `.md` 파일의 본문과 맨 위 설정을 수정합니다. 기본 주제는 `vla`이고, 시리즈와 순서를 생략하면 개별 기록이 됩니다.
2. 같은 폴더의 `images/`, `code/`, `files/`에 필요한 자료를 넣습니다. 자료는 폴더에 넣는 것만으로 본문에 표시되지 않으며 아래처럼 삽입하거나 링크해야 합니다. 코드 파일은 첨부파일로 제공되며 서버에서 실행되지 않습니다.
3. 새 글은 `published: false`인 초안입니다. 준비되면 **본문 맨 위에서 `published: true`로 변경**합니다. 폴더를 옮길 필요는 없습니다.
4. 글 폴더를 GitHub `main`에 저장하면 자동 배포됩니다. 스크립트 실행만으로 게시되지는 않습니다.

`published: false`인 글과 그 폴더의 자료는 일반 블로그 빌드에 포함되지 않습니다. 다만 저장소가 공개이므로 GitHub에 올린 원본은 열람 가능합니다. 혼자만 볼 초안은 로컬에 보관하세요.

### 그림·코드·첨부파일 넣기

`images/architecture.png`를 넣은 뒤 본문에 아래 한 줄을 추가하면 설명과 클릭 확대를 지원하는 그림이 됩니다. 이 전용 helper는 같은 글의 `images/`에서 찾으므로 매번 날짜나 폴더 전체 경로를 입력할 필요가 없습니다.

```liquid
{% include post_image.liquid file="architecture.png" alt="모델 구조" caption="그림 설명과 출처" %}
```

글 폴더의 이미지는 원본 파일을 반응형 너비로 표시합니다. 공용 `assets/img/` 방식과 달리 여러 해상도의 WebP 변환은 하지 않습니다. 사진이 많으면 업로드 전에 과도하게 큰 원본을 줄이는 편이 좋습니다.

파일 링크는 다음처럼 작성합니다. `page.asset_dir`은 빌드할 때 자동으로 정해집니다.

```liquid
[예제 코드]({{ page.asset_dir | append: '/code/example.py' | relative_url }})
[첨부 PDF]({{ page.asset_dir | append: '/files/notes.pdf' | relative_url }})
```

코드를 본문에도 보여주려면 일반 Markdown 코드 블록을 사용합니다.

````markdown
```python
action_tokens = action_tokenizer(action)
```
````

`images/`, `code/`, `files/` 안의 자료는 원본 그대로 복사됩니다. 숨김 파일과 심볼릭 링크는 복사하지 않습니다. 폴더명과 본문 파일의 날짜·이름을 일치시킨 채 유지해 주세요. 이름을 바꿀 때는 둘을 함께 변경해야 합니다.

터미널을 쓰지 않을 때는 생성한 폴더를 GitHub에서 열어 본문을 편집하고 자료를 업로드할 수 있습니다. 새 폴더 생성은 이 스크립트나 Codex로 진행하세요.

## 주제별 목차와 읽는 순서

첫 화면(`/`)은 주제별 목차입니다. `태그`는 주제에 관계없이 같은 태그의 글을 모으며, `전체 글`(`/blog/`)은 게시 날짜순의 보조 목록입니다. 소개는 `/about/`, CV는 `/cv/`에 있습니다.

글 파일 맨 위의 `---` 사이에 다음처럼 적습니다. 아래 예시는 사용법이며 공개 글이 아닙니다.

```yaml
---
layout: post
title: "OpenVLA의 행동 표현 이해하기"
description: "연속 행동을 action token으로 바꾸는 과정을 정리합니다."
topic: vla
series: OpenVLA 읽기
series_order: 20
tags: [VLA, 행동표현, 모방학습]
toc:
  sidebar: right
---
```

- **주제**: `topic`에 `_data/topics.yml`의 `id`를 적습니다. 현재 `vla`, `tactile`, `interpretability`가 있습니다. 새 주제는 이 파일에 항목을 추가하면 됩니다. 배열의 위아래 순서가 홈의 주제 순서입니다.
- **시리즈**: 같은 주제 안에서 `series` 이름이 같으면 하나로 묶입니다. 별도의 시리즈 등록은 필요 없습니다. 띄어쓰기를 포함해 같은 이름을 사용하세요. 시리즈 묶음끼리는 이름순으로 표시됩니다.
- **읽는 순서**: `series_order`에는 따옴표 없는 숫자를 적습니다. 작은 숫자가 먼저 보입니다. `10, 20, 30`처럼 간격을 두면 나중에 `15`를 넣기 쉽습니다. 같은 시리즈에서 순서 번호를 중복하지 않는 것을 권장합니다.
- **번호를 생략한 글**: 같은 시리즈의 번호 있는 글 다음에 놓입니다. 게시 날짜는 순서 지정과 별개로 유지됩니다.
- **시리즈를 생략한 글**: 그 주제의 ‘개별 기록’으로 모입니다. 주제를 생략했거나 등록되지 않은 `topic`을 적은 글은 ‘그 밖의 기록’에 남아 있어 사라지지 않습니다.
- **태그**: `tags`에 여러 값을 적으면 태그 목록과 각 태그의 글 목록이 자동 생성됩니다. 한글과 띄어쓰기도 사용할 수 있습니다. 같은 개념은 같은 표기로 유지하세요.

순서 변경은 글의 `series_order` 숫자를 수정하고 저장하면 됩니다. 파일 이름의 날짜나 실제 작성 날짜를 바꿀 필요가 없습니다. 드래그해서 순서를 바꾸는 관리 화면은 없습니다.

새 주제의 `id`에는 영문 소문자·숫자·하이픈을 사용하고, 서로 다른 주제에 같은 ID를 쓰지 마세요. `other`는 ‘그 밖의 기록’을 위해 예약되어 있습니다.

예를 들어 처음 두 글을 `10`, `30`으로 게시한 뒤, 나중에 추가한 선수 개념 글에 `20`을 주면 목차에서는 `10 → 20 → 30` 순서로 표시됩니다.

## 구조 검증

`python3 scripts/check_reading_navigation.py`는 별도 임시 폴더에 테스트 글을 만든 뒤 실제 Jekyll 빌드를 통해 숫자순 정렬, 누락 항목 처리와 태그 링크를 검증합니다. 테스트 글은 공개 저장소의 `_posts`나 배포 결과에 들어가지 않습니다.
정상 사이트를 빌드한 뒤 `python3 scripts/check_reading_navigation.py --production-dir _site`로 테스트 글이 배포 파일에 섞이지 않았는지도 확인합니다. GitHub Actions에서도 두 검사를 실행합니다.

CV는 기존 LaTeX 원본을 편집해 만든 PDF를 `assets/pdf/Ganguk_Lee_CV.pdf`에 두고, `_pages/cv.md`에서 열기·다운로드 링크와 페이지 미리보기를 제공합니다. PDF를 교체하면 미리보기 이미지와 링크의 버전 값도 함께 갱신합니다.

## GitHub Pages

저장소 Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 지정합니다.
`main`에 변경을 push하면 `.github/workflows/pages.yml`이 빌드한 후 Pages에 배포합니다.

## 로컬 실행

Ruby 3.3.5, Bundler 4.0.6, Node.js와 ImageMagick이 필요합니다.

```sh
bundle install
bundle exec jekyll serve
```

로컬 주소는 `http://localhost:4000/research-notes/`입니다.

새 폴더형 글의 `published: false` 초안까지 로컬에서 보려면 `bundle exec jekyll serve --unpublished`를 사용합니다. 기존 `_drafts/` 초안은 `--drafts` 옵션을 사용합니다. GitHub의 Markdown Preview는 Liquid 이미지 helper와 실제 테마를 완전히 렌더링하지 않으므로 최종 모양은 Jekyll 미리보기에서 확인합니다.
