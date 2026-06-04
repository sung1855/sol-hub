#!/usr/bin/env bash
# sol-hub — 재배포 스크립트 (자체 VM, 멱등)
# 실행: 서비스 계정으로  sudo -u solhub ./deploy/deploy.sh
# 전제: /var/www/sol-hub 체크아웃, .env.local(권한 600) 존재, corepack 으로 pnpm 활성.
set -euo pipefail

APP_DIR="/var/www/sol-hub"
cd "$APP_DIR"

echo "==> git pull (fast-forward only)"
git pull --ff-only

echo "==> install deps (frozen lockfile)"
pnpm install --frozen-lockfile

echo "==> prisma generate"
pnpm exec prisma generate

echo "==> prisma migrate deploy (운영용 — 미적용 마이그레이션만)"
pnpm exec prisma migrate deploy

echo "==> next build"
NODE_ENV=production pnpm build

echo "==> restart systemd service"
# sudoers 에 solhub ALL=(root) NOPASSWD: /bin/systemctl restart sol-hub 허용 필요
sudo systemctl restart sol-hub

echo "==> done. status:"
systemctl --no-pager status sol-hub | head -n 5
