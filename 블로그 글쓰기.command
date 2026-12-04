#!/bin/zsh
# Resolve the repository even when Finder starts this from another directory.
set -eu
editor_root="${0:A:h}"
for editor_python in "$(command -v python3 || true)" /opt/homebrew/bin/python3 /usr/local/bin/python3 /usr/bin/python3; do
  if [[ -n "$editor_python" && -x "$editor_python" ]] && "$editor_python" -c 'import sys; raise SystemExit(sys.version_info < (3, 9))' >/dev/null 2>&1; then
    exec "$editor_python" "$editor_root/scripts/serve_editor.py" "$@"
  fi
done
print -u2 "Python 3.9 이상을 찾지 못했습니다. Python을 설치한 뒤 다시 실행해 주세요."
print -u2 "아무 키나 누르면 닫힙니다."
read -k 1 || true
exit 1
