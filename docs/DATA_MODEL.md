# DATA MODEL

ADR-0001: PostgreSQL + Prisma.

## 1. 엔티티

### 1.1 `Solution`
공개 페이지와 관리자 CRUD의 중심 엔티티.

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | 내부 식별자 |
| slug | String | unique, not null | URL용 슬러그 (예: `3d-planner`) |
| title | String | not null | 카드/상세 페이지 제목 |
| summary | String | not null, <=160 | 카드용 짧은 소개글 |
| description | Text | nullable | 상세 페이지 본문 (Markdown) |
| thumbnailUrl | String | nullable | 썸네일 이미지 URL (로컬/원격) |
| tags | String[] | default `[]` | 태그 배열 (Postgres text[]) |
| published | Boolean | default `true` | 비공개 저장용 플래그 |
| createdById | String | nullable, FK → AdminUser.id, SetNull | 등록자 (EDITOR 소유 추적용) |
| createdAt | DateTime | default now() | |
| updatedAt | DateTime | @updatedAt | |

- `externalUrl` 컬럼은 `SolutionLink[]` 관계로 대체됨 (마이그레이션 `add-solution-links` 참조).

### 1.2 `AdminUser`
관리자 인증 대상. 초기에는 시드로 1명(SUPERADMIN) 주입.

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | |
| email | String | unique, not null | 로그인 ID |
| passwordHash | String | not null | bcrypt 해시 |
| role | AdminRole | default ADMIN | 역할 enum (ADR-0018) |
| createdAt | DateTime | default now() | |

**AdminRole enum** (ADR-0018):
- `SUPERADMIN`: 모든 권한 (admin 추가/삭제/역할 변경 + 솔루션 CRUD)
- `ADMIN`: 솔루션 CRUD + 자기 비밀번호 변경
- `EDITOR`: 솔루션 CRUD만

## 2. Prisma 스키마 초안

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Solution {
  id           String   @id @default(cuid())
  slug         String   @unique
  title        String
  summary      String
  description  String?
  thumbnailUrl String?
  externalUrl  String
  tags         String[] @default([])
  published    Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([published, createdAt])
}

enum AdminRole {
  SUPERADMIN
  ADMIN
  EDITOR
}

model AdminUser {
  id           String    @id @default(cuid())
  email        String    @unique
  passwordHash String
  role         AdminRole @default(ADMIN)
  createdAt    DateTime  @default(now())
}
```

## 3. 시드 데이터 (예시)
`prisma/seed.ts` 에서 관리자 1명 + 샘플 Solution 3건.

```ts
// 관리자 1
{ email: "admin@example.com", passwordHash: bcrypt.hashSync("change-me", 10) }

// Solution 샘플
[
  { slug: "3d-planner", title: "3D Planner", summary: "...", externalUrl: "https://...", tags: ["3d", "planner"] },
  { slug: "kanban-lite", ... },
  { slug: "diagram-studio", ... },
]
```

## 4. 마이그레이션 정책
- 스키마 변경은 **반드시** `prisma migrate dev` 로 생성, 수동 SQL 수정 금지.
- 프로덕션 배포 시 `prisma migrate deploy`.
- 파괴적 변경(컬럼 drop 등)은 [shared/decisions.md](../shared/decisions.md) 에 ADR로 남기고 진행.

### 1.3 `SolutionSlugAlias` (F3 추가)
슬러그 변경 이력 테이블. 옛 URL 접근 시 새 슬러그로 308 리다이렉트에 사용.

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | |
| oldSlug | String | unique, not null | 이전 슬러그 값 |
| solutionId | String | FK → Solution.id, Cascade | 현재 솔루션 참조 |
| createdAt | DateTime | default now() | |

- `Solution`에 `aliases SolutionSlugAlias[]` 역참조 추가.
- `onDelete: Cascade` — 솔루션 삭제 시 alias 자동 정리.

### 1.4 `Category` (D2 추가)

1차 분류 엔티티. flat structure (트리는 M3+ 검토).

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | |
| slug | String | unique, not null | URL용 슬러그 |
| name | String | not null, <=100 | 표시 이름 |
| sortOrder | Int | default 0 | 정렬 순서 (작은 값이 앞) |
| createdAt | DateTime | default now() | |
| updatedAt | DateTime | @updatedAt | |

- `Solution.categoryId String?` (nullable, SetNull onDelete) 추가.
- tags String[]는 2차 키워드 필터로 유지 (제거 금지).
- 어드민 CRUD: SUPERADMIN / ADMIN만. EDITOR는 솔루션 CRUD만.

### 1.5 `SolutionLink` (add-solution-links 추가)

솔루션별 외부 URL 목록. 기존 단일 `externalUrl` 컬럼을 복수 링크로 일반화.

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | |
| solutionId | String | FK → Solution.id, Cascade | |
| label | String | not null, 1~50자 trim | 버튼 레이블 (예: "데모 사이트") |
| url | String | not null, http/https only | 외부 URL |
| sortOrder | Int | default 0 | 표시 순서 (작은 값이 앞) |
| createdAt | DateTime | default now() | |

- `Solution.links SolutionLink[]` 역참조 추가.
- `onDelete: Cascade` — 솔루션 삭제 시 자동 정리.
- `@@index([solutionId, sortOrder])`.
- 솔루션당 최대 3개 제한 (Zod 검증에서 강제).

### 1.6 `SolutionAsset` (D3 추가)

솔루션별 추가 스크린샷. thumbnailUrl 외의 보조 이미지를 정렬 순서와 함께 저장.

| 필드 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | String (cuid) | PK | |
| solutionId | String | FK → Solution.id, Cascade | |
| url | String | not null | https?:// 또는 /uploads/ 또는 /seed/ |
| caption | String? | nullable, <=200 | 이미지 설명 |
| sortOrder | Int | default 0 | 표시 순서 (작은 값이 앞) |
| createdAt | DateTime | default now() | |

- `Solution.assets SolutionAsset[]` 역참조 추가.
- `onDelete: Cascade` — 솔루션 삭제 시 asset DB 행 + 로컬 storage 파일 자동 정리.
- `@@index([solutionId, sortOrder])`.

## 5. 추후 확장 후보
- `Category` 계층(트리) 구조 — 현재는 flat (M3+ 이후 검토).
