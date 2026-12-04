# Research Notes

이강욱의 논문 읽기 기록과 CV를 위한 GitHub Pages 사이트입니다.

- 테마: [al-folio v1.2](https://github.com/alshedivat/al-folio/releases/tag/v1.2)
- 원본 commit: `b95d6d61a1b0663529094b1b5f4fbe8aa41f8a04`
- 블로그 주소: [Research Notes](https://2e2guk.github.io/research-notes/)
- [기존 블로그](https://2e2guk.github.io/)와는 별도로 운영합니다.

## 글쓰기

[글쓰기 편집기](https://2e2guk.github.io/research-notes/admin/)는 **Sveltia CMS 시각 편집기**입니다. 제목·태그·시리즈를 입력하고 본문을 작성하면서 그림을 붙여넣거나 끌어 놓을 수 있습니다. 그림은 글을 저장할 때 해당 글 폴더의 `images/`에 함께 저장됩니다. 자세한 순서는 [글쓰기 안내](admin/help.html)를 참고하세요.

### Mac에서 작성하기

1. 저장소 폴더의 **`블로그 글쓰기.command`**를 더블클릭합니다. Python 3.9 이상이 필요하며 Chrome에서 편집기가 열립니다.
2. **Work with Local Repository**를 누르고 **`research-notes` 폴더 전체**를 선택합니다. `_posts`만 선택하지 않습니다. GitHub 인증은 필요 없습니다.
3. 새 글을 만들거나 기존 글을 편집하고 저장합니다. 편집하는 동안 터미널 창은 열어 두고, 마치면 `Ctrl+C`로 종료합니다.
4. 인터넷에 연결된 뒤 **GitHub Desktop 또는 Codex로 변경 내용을 확인하고 commit · push**합니다. 로컬 편집기는 GitHub에 자동 업로드하지 않습니다.

편집기 본체는 저장소에 포함되어 있어 인터넷 없이도 열 수 있습니다. 오프라인에서는 본문과 로컬 PNG/JPEG 이미지를 중심으로 사용하세요. 외부 이미지·링크와 GitHub 동기화 등 인터넷을 쓰는 기능에는 연결이 필요합니다.

### GitHub에 바로 저장하기

공개 사이트의 [편집기](https://2e2guk.github.io/research-notes/admin/)에서 작성하려면 인터넷 연결과 GitHub 인증이 필요합니다. GitHub의 **fine-grained personal access token**을 만들 때 접근 대상을 **`research-notes` 저장소 하나**로 한정하고 **Contents → Read and write**를 허용합니다. 편집기의 **Sign In with Token**에 입력하며, 토큰을 저장소 파일이나 채팅에 적지 않습니다.

이 모드에서 저장하면 GitHub `main`에 반영되고 사이트 빌드가 실행됩니다. 로컬과 온라인을 번갈아 사용할 때는 다른 곳에서 바꾼 내용을 먼저 가져오되, 로컬 변경을 보존한 뒤 병합하세요.

새 글의 **블로그에 공개**는 기본적으로 꺼져 있습니다(`published: false`). 준비되면 켜고 저장한 변경을 GitHub에 반영하세요. **공개가 꺼져 있어도 GitHub에 올린 원본은 공개 저장소에서 읽을 수 있습니다.** 혼자만 볼 글과 그림은 로컬에만 보관하세요.

## 수정할 파일

| 작업 | 파일 |
| --- | --- |
| 소개 | `_pages/about.md` |
| CV | `_pages/cv.md`와 `assets/pdf/Ganguk_Lee_CV.pdf` |
| 새 논문 글 | 위 시각 편집기에서 생성 (`scripts/new_post.py`도 선택 가능) |
| 글 본문 | `_posts/YYYY-MM-DD-slug/YYYY-MM-DD-slug.md` |
| 글의 그림·코드·첨부파일 | 같은 글 폴더의 `images/`, `code/`, `files/` |
| 새 글 기본 양식 | 편집기: `admin/config.yml`의 `body.default`; 스크립트: `_templates/post/post.md.template` |
| 기존 방식의 글 초안 | `_drafts/paper-review.md` (계속 사용 가능) |
| 공용 그림·PDF | `assets/img/`, `assets/pdf/` |
| 사이트 설정 | `_config.yml` |
| 홈의 대표 태그·설명·목차 순서 | `_data/topics.yml` |

기본 검색은 제목과 글의 짧은 설명을 대상으로 합니다. 라이트/다크 전환, 수식과 클릭 이미지 확대 기능을 활성화했습니다.
기존 `_posts/YYYY-MM-DD-title.md` 글도 그대로 지원합니다. 새 글은 본문과 자료를 한 폴더에 모읍니다.

## 글과 자료의 저장 구조

예를 들어 다음처럼 저장됩니다. 편집기에서 글을 만들면 별도로 폴더를 만들 필요가 없습니다. `code/`와 `files/`는 첨부할 자료가 있을 때 추가합니다.

```text
_posts/2026-12-02-openvla-action-token/
├── 2026-12-02-openvla-action-token.md   # 본문과 제목·태그·시리즈 설정
├── images/                            # 논문 그림, 캡처
├── code/                              # 예제 코드
└── files/                             # PDF 등 첨부파일
```

### 그림·코드·첨부파일 넣기

시각 편집기에서는 그림을 붙여넣거나 끌어 놓습니다. Markdown 소스나 다른 편집기에서는 일반적인 상대 경로로 작성하면 됩니다.

```markdown
![모델 구조](./images/architecture.png)
[예제 코드](./code/example.py)
[첨부 PDF](./files/notes.pdf)
```

그림 설명과 출처를 캡션으로 표시하려면 기존 Liquid helper도 선택해서 사용할 수 있습니다.

```liquid
{% include post_image.liquid file="architecture.png" alt="모델 구조" caption="그림 설명과 출처" %}
```

자료는 폴더에 넣는 것만으로 본문에 표시되지 않으므로 삽입하거나 링크해야 합니다. 코드를 본문에 보여주려면 코드 블록을 사용하세요. 첨부한 코드 파일은 서버에서 실행되지 않습니다.

`images/`, `code/`, `files/` 안의 자료는 원본 그대로 복사하며 숨김 파일과 심볼릭 링크는 제외합니다. 이미지가 크면 업로드 전에 줄이는 편이 좋습니다. 폴더명과 본문 파일의 날짜·이름을 일치시켜 유지하세요.

터미널에서 새 글을 만드는 방식도 계속 사용할 수 있습니다. `python3 scripts/new_post.py`는 제목과 폴더 이름을 물어보고 `_templates/post/`를 복사해 초안을 만듭니다. 기존 글을 덮어쓰거나 GitHub에 업로드하지 않습니다. 옵션은 `python3 scripts/new_post.py --help`에서 확인하세요.

## 주제별 목차와 읽는 순서

첫 화면(`/`)은 대표 태그를 주제로 삼은 목차입니다. **한 글에 여러 태그를 달면 각각의 목차와 태그별 목록에 모두 표시됩니다.** 글 파일과 주소는 하나이며 복사본을 만들지 않습니다. `태그`(`/tags/`)에는 사용한 모든 태그가 모이고, `전체 글`(`/blog/`)은 게시 날짜순의 보조 목록입니다. 소개는 `/about/`, CV는 `/cv/`에 있습니다.

글 파일 맨 위의 `---` 사이에 다음처럼 적습니다. 아래 예시는 사용법이며 공개 글이 아닙니다.

```yaml
---
layout: post
title: "OpenVLA의 행동 표현 이해하기"
description: "연속 행동을 action token으로 바꾸는 과정을 정리합니다."
series: OpenVLA 읽기
series_order: 20
tags: [vla, architecture, openvla, 행동표현, 모방학습]
toc:
  sidebar: right
---
```

- **홈의 대표 주제**: `vla`, `tactile`, `interpretability`, `architecture`, `dataset`, `benchmark` 태그를 목차로 보여 줍니다. `_data/topics.yml`에서 추가·삭제하거나 순서를 바꿀 수 있습니다. 글의 `tags`에 해당 `id`를 넣으면 그 목차에 나타납니다.
- **시리즈**: 각 주제·태그 목록에서 `series` 이름이 같은 글끼리 묶입니다. 별도의 시리즈 등록은 필요 없습니다. 띄어쓰기를 포함해 같은 이름을 사용하세요. 시리즈 묶음끼리는 이름순으로 표시됩니다. 특정 태그의 목록에서는 그 태그가 달린 시리즈 글만 보입니다.
- **읽는 순서**: `series_order`에는 따옴표 없는 숫자를 적습니다. 작은 숫자가 먼저 보입니다. `10, 20, 30`처럼 간격을 두면 나중에 `15`를 넣기 쉽습니다. 같은 시리즈에서 순서 번호를 중복하지 않는 것을 권장합니다.
- **번호를 생략한 글**: 같은 시리즈의 번호 있는 글 다음에 놓입니다. 게시 날짜는 순서 지정과 별개로 유지됩니다.
- **시리즈를 생략한 글**: 그 주제·태그의 ‘개별 기록’으로 모입니다. 홈의 대표 주제에 해당하지 않는 글은 ‘그 밖의 기록’에 남아 있습니다.
- **자유로운 태그**: `transformer`, `clip`, `representation-learning` 등 새 태그는 글에 적기만 하면 목록이 자동 생성됩니다. 홈 목차에 등록할 필요는 없습니다. 한글과 띄어쓰기도 사용할 수 있습니다. 영어는 소문자와 하이픈으로 표기를 통일하세요. `VLA`와 `vla`처럼 같은 주소로 바뀌는 표기는 섞지 마세요.
- **기존 글 호환**: 기존 `topic: vla` 같은 값은 계속 홈 분류에 사용됩니다. 새 글에는 `topic`을 적지 않아도 됩니다. 기존 생성 명령의 `--topic vla`는 이제 `vla` 태그를 추가합니다.

### 하나의 논문을 여러 주제에서 찾기

예를 들어 모델 구조와 평가 방법을 함께 정리한 글은 다음처럼 설정합니다.

```yaml
tags: [benchmark, architecture, transformer]
series: Transformer 읽기
series_order: 20
```

이 글은 홈의 **모델 아키텍처**와 **벤치마크와 평가** 목차에 모두 나타납니다. `/tags/`에서도 `benchmark`, `architecture`, `transformer` 각각을 눌러 같은 글을 찾을 수 있습니다. 각 태그 안의 시리즈 순서는 `series_order`를 따릅니다.

태그 목록에는 **공개한 글에 사용된 태그만** 나타납니다. 아직 글이 없는 홈의 주제 카드는 빈 목차로 이동하며, 없는 태그 페이지로 연결하지 않습니다.

순서 변경은 편집기의 **시리즈 안의 순서** 또는 글의 `series_order` 숫자를 수정하고 저장하면 됩니다. 파일 이름의 날짜나 실제 작성 날짜를 바꿀 필요가 없습니다. 드래그해서 순서를 바꾸는 방식은 지원하지 않습니다.

새 주제의 `id`에는 영문 소문자·숫자·하이픈을 사용하고, 서로 다른 주제에 같은 ID를 쓰지 마세요. `other`는 ‘그 밖의 기록’을 위해 예약되어 있습니다.

예를 들어 처음 두 글을 `10`, `30`으로 게시한 뒤, 나중에 추가한 선수 개념 글에 `20`을 주면 목차에서는 `10 → 20 → 30` 순서로 표시됩니다.

## 구조 검증

`python3 scripts/check_reading_navigation.py`는 별도 임시 폴더에 테스트 글을 만든 뒤 실제 Jekyll 빌드를 통해 숫자순 정렬, 누락 항목 처리와 태그 링크를 검증합니다. 테스트 글은 공개 저장소의 `_posts`나 배포 결과에 들어가지 않습니다.
정상 사이트를 빌드한 뒤 `python3 scripts/check_reading_navigation.py --production-dir _site`로 테스트 글이 배포 파일에 섞이지 않았는지도 확인합니다. GitHub Actions에서도 두 검사를 실행합니다.

CV는 기존 LaTeX 원본을 편집해 만든 PDF를 `assets/pdf/Ganguk_Lee_CV.pdf`에 두고, `_pages/cv.md`에서 열기·다운로드 링크와 페이지 미리보기를 제공합니다. PDF를 교체하면 미리보기 이미지와 링크의 버전 값도 함께 갱신합니다.

## GitHub Pages

저장소 Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 지정합니다.
`main`에 변경을 push하면 `.github/workflows/pages.yml`이 빌드한 후 Pages에 배포합니다.

## 블로그 전체 미리보기

아래는 실제 테마까지 확인하는 Jekyll 미리보기입니다. 위의 로컬 글쓰기 편집기를 여는 데는 필요하지 않습니다. Ruby 3.3.5, Bundler 4.0.6, Node.js와 ImageMagick을 사용합니다.

```sh
bundle install
bundle exec jekyll serve
```

로컬 주소는 `http://localhost:4000/research-notes/`입니다.

새 폴더형 글의 `published: false` 초안까지 로컬에서 보려면 `bundle exec jekyll serve --unpublished`를 사용합니다. 기존 `_drafts/` 초안은 `--drafts` 옵션을 사용합니다. GitHub의 Markdown Preview는 Liquid 이미지 helper와 실제 테마를 완전히 렌더링하지 않으므로 최종 모양은 Jekyll 미리보기에서 확인합니다.
