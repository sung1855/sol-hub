#!/usr/bin/env bash
# db.sh — 로컬 PostgreSQL 헬퍼 (Bash/WSL 용). 기본 경로는 Windows 네이티브 Postgres(ADR-0007).
# Windows 주 개발 환경에서는 scripts/db.ps1 을 권장. 이 스크립트는 WSL/리눅스 환경 보조.
# 사용: bash scripts/db.sh {status|createdb|psql|migrate|seed|reset}

set -euo pipefail
cmd="${1:-}"

case "$cmd" in
  status)
    if command -v systemctl >/dev/null 2>&1; then
      systemctl status postgresql --no-pager || true
    else
      pg_isready -h localhost -p 5432 || true
    fi
    ;;
  createdb)
    createdb -U postgres -h localhost -p 5432 sol_hub
    ;;
  psql)
    psql -U postgres -h localhost -p 5432 -d sol_hub
    ;;
  migrate)
    pnpm prisma migrate dev
    ;;
  seed)
    pnpm prisma db seed
    ;;
  reset)
    echo "[db.sh] 정말로 DB를 초기화하시겠습니까? (yes 입력): "
    read -r ans
    if [ "$ans" = "yes" ]; then
      pnpm prisma migrate reset --force
    else
      echo "[db.sh] 취소."
    fi
    ;;
  *)
    echo "usage: bash scripts/db.sh {status|createdb|psql|migrate|seed|reset}"
    exit 2
    ;;
esac
